// how much work goes into the picture, for slower computers: the Graphics picker in the pause menu
// (GAME_SETTINGS.graphics). nothing about how the game plays changes, only how it looks. a new level is
// a line here, best first

const GRAPHICS_LEVELS = {
  // lightEvery: the light's worked out again every this many frames, and the last one's used in between,
  // with the characters' own light moved along with them (Lighting.follow())
  // lightCarried: the same while someone's walking with a light that casts shadows, or they jump along
  // lightMargin: px it reaches past the screen, so it still covers it when the camera's moved
  // shadowed, beams: the most lights with shadows, and beams, at once (LIGHTING.maxShadowed)
  // lightSharp: light map pixels across one light pixel, at most (Lighting.sharpness())
  // plain: no bounce, dark corners or rims (0 for these lightSettings)
  // cast: everything casts its own shape as a shadow. without, only buildings do, and the rest just darken the
  // ground round their feet (groundshade.js)
  // lightCell: light pixels are at least this big (world px)
  // lightParts: the light's worked out over a few frames instead, so none of them is a long one, starting again
  // lightEvery frames after the last was done, or sooner if the camera's moving
  // people: characters and cars are in the light, casting shadows. without, they're lit like the ground they're over,
  // with a plain shadow at their feet (Lighting.peopleShadows()), and glowing paint is drawn every frame (lightlive.js),
  // so nothing trails after them however old the light is
  // waterEvery: liquids, and what's mirrored in them, are worked out again every this many frames (surface.js)
  // plants: how often the grass is drawn again, times its usual (PLANTS.draws)
  // particles: how much of the weather, smoke, sparks... that keep being made there is, times the usual (ParticleEmitters)
  // poseEvery: townsfolk's arms are worked out every this many frames (townsfolk.js)
  // density: the most real px a game px is drawn with (fitResolution() in sketch.js)
  // noCard: what's different without a graphics card, where every px drawn costs. with one, a sharp
  // picture takes no longer than a blurry one, so only these make it blurry
  high: { label: 'High', waterEvery: 1, lightParts: false, people: true, lightEvery: 1, lightCarried: 1, lightMargin: 0, shadowed: Infinity, beams: Infinity, lightSharp: 2, plain: false, cast: true, lightCell: 0, plants: 1, particles: 1, poseEvery: 1, density: 4 },
  medium: { label: 'Medium', waterEvery: 2, lightParts: false, people: true, lightEvery: 2, lightCarried: 1, lightMargin: 16, shadowed: 12, beams: 12, lightSharp: 2, plain: false, cast: true, lightCell: 0, plants: 1, particles: 1, poseEvery: 1, density: 2 },
  low: { label: 'Low', waterEvery: 3, lightParts: false, people: true, lightEvery: 3, lightCarried: 2, lightMargin: 24, shadowed: 3, beams: 4, lightSharp: 2, plain: true, cast: true, lightCell: 0, plants: 0.5, particles: 0.7, poseEvery: 2, density: 2, noCard: { lightSharp: 1, lightParts: true, people: false, lightEvery: 8, lightMargin: 64, density: 1 } },
  lowest: { label: 'Lowest', waterEvery: 4, lightParts: true, people: false, lightEvery: 4, lightCarried: 4, lightMargin: 64, shadowed: 0, beams: 4, lightSharp: 1, plain: true, cast: true, lightCell: 0, plants: 0.4, particles: 0.5, poseEvery: 2, density: 2, noCard: { lightSharp: 1, lightEvery: 12, beams: 0, cast: false, density: 1 } },
};
// with the camera zoomed out there's a lot more to draw, but everything on it moves fewer px of the screen, so
// things that move by themselves are worked out less often, whatever the level (Graphics.now). under `below` zoom
// it's at least these, as in the levels above, and the plants, trees and mist slow down with the zoom to `plants` of
// their usual
const GRAPHICS_FAR = { below: 0.8, waterEvery: 2, lightEvery: 2, lightCarried: 2, lightMargin: 32, poseEvery: 2, plants: 0.5 };
const GRAPHICS_PLAIN = { lightBounce: 0, lightCorners: 0, lightRim: 0 };

// on Automatic: a test behind the loading screen (Graphics.check()) picks the best level that's fast enough. then while
// playing it goes down a level if it's under `slow` frames a second for `over` ms, twice in a row, and the second wasn't
// `better` times as fast, which is a game that's still warming up. it only stays there if that's fast enough, or at least
// `better` times as fast. somewhere new starts on the test's level again, as it might not be as busy.
// a browser that's holding every page back (a laptop saving its battery) runs the same on any of them, so that
// keeps the best picture
// the test times each level for `test` ms at a time. it's paused, and playing takes up to `busier` times as much work
const GRAPHICS_AUTO = { slow: 57, over: 3000, better: 1.08, test: 500, busier: 1.5 };
const GRAPHICS_STORAGE_KEY = 'sq-graphics';

const Graphics = {
  // the level Automatic's on, and the one the test picked
  found: 'high',
  best: 'high',
  // the test's going on, and the game's drawn only by it (setPace() in sketch.js)
  checking: false,
  // ms each frame's taken since it last looked, and the last frame, if that was a long one
  times: [],
  long: false,
  // how fast it was the last time it looked, if that was too slow
  before: null,
  // the level it came down from and how fast that was, till it's known if it helped
  trying: null,
  // going down didn't help, so it's stopped trying
  settled: false,

  // the level it's drawn at now, zoom and all
  get now() {
    const set = GRAPHICS_LEVELS[GAME_SETTINGS.graphics] ?? GRAPHICS_LEVELS[this.found];
    const level = set.noCard && !(LIGHTING.gpu && GLCanvas.on()) ? { ...set, ...set.noCard } : set;
    return this.far ? this.from(level, gameCamera.zoom) : level;
  },

  // is the camera zoomed out, or on its way there or back? (sketch.js, which the tests go without)
  get far() {
    return typeof gameCamera !== 'undefined' && Math.min(gameCamera?.zoom, gameCamera?.widest) < GRAPHICS_FAR.below;
  },

  // a level from as far off as zoom is
  from(level, zoom) {
    const far = { ...level, plants: level.plants * Math.max(GRAPHICS_FAR.plants, zoom) };
    for (const key of ['waterEvery', 'lightEvery', 'lightCarried', 'lightMargin', 'poseEvery']) far[key] = Math.max(level[key], GRAPHICS_FAR[key]);
    // light px smaller than the screen's can't be seen
    if ((LIGHTING.cell * zoom * pixelDensity()) / level.lightSharp < 1) far.lightSharp = 1;
    return far;
  },

  // finds the level this computer's fast enough for, going down from the best, with draw() drawing a frame of the
  // game. only once if that's the best one. otherwise it's tested again each visit, in case the computer was busy
  async check(draw) {
    let saved = null;
    try { saved = localStorage.getItem(GRAPHICS_STORAGE_KEY); } catch (e) {}
    const names = Object.keys(GRAPHICS_LEVELS);
    if (GAME_SETTINGS.graphics !== 'auto' || saved === names[0]) return;
    this.checking = true;
    // the screen's own rate, which nothing can beat
    const enough = Math.max(1000 / GRAPHICS_AUTO.slow, (await this.time(() => {})) * 1.1);
    for (const name of names) {
      this.use(name);
      // there's nothing below it to go to
      if (name === names.at(-1)) break;
      // the first frames are always slow, so it gets longer for as long as it's still speeding up
      let before = Infinity;
      let ms = await this.time(draw);
      while (ms > enough && ms * GRAPHICS_AUTO.better < before) {
        before = ms;
        ms = await this.time(draw);
      }
      if (ms <= enough) break;
    }
    this.best = this.found;
    this.checking = false;
  },

  // how many ms a frame would take in play
  async time(draw) {
    const gaps = [];
    const work = [];
    const next = () => new Promise((done) => requestAnimationFrame(done));
    let last = await next();
    const end = last + GRAPHICS_AUTO.test;
    while (last < end || gaps.length < 5) {
      const start = performance.now();
      draw();
      work.push(performance.now() - start);
      const now = await next();
      gaps.push(now - last);
      last = now;
    }
    // the gaps have the graphics card's work in them too, but are never shorter than the screen's own
    return Math.max(this.usual(gaps), this.usual(work) * GRAPHICS_AUTO.busier);
  },

  // the average without the slowest tenth, as those are something loading
  usual(times) {
    const most = [...times].sort((a, b) => a - b).slice(0, Math.ceil(times.length * 0.9));
    return most.reduce((a, b) => a + b) / most.length;
  },

  // somewhere new (loadMap() in sketch.js)
  arrive() {
    this.times = [];
    this.before = this.trying = null;
    this.found = this.best;
    fitResolution(); // sketch.js
  },

  // every frame, ms since the last one. only counts while playing, as that's what has to be smooth
  watch(ms, playing) {
    if (GAME_SETTINGS.graphics !== 'auto' || !playing || this.settled) {
      this.times = [];
      this.before = null;
      return;
    }
    // a long one on its own is a tab that's been away, but one after another is a very slow computer
    const alone = ms > 500 && !this.long;
    this.long = ms > 500;
    if (alone) return;
    this.times.push(ms);
    if (this.times.reduce((a, b) => a + b) < GRAPHICS_AUTO.over) return;
    const fps = 1000 / this.usual(this.times);
    const { before } = this;
    this.times = [];
    this.before = null;
    if (fps >= GRAPHICS_AUTO.slow) {
      this.trying = null;
      return;
    }
    if (before === null || fps >= before * GRAPHICS_AUTO.better) {
      this.before = fps;
      return;
    }
    if (this.trying && fps >= this.trying.fps * GRAPHICS_AUTO.better) this.trying = null;
    const names = Object.keys(GRAPHICS_LEVELS);
    const next = names[names.indexOf(this.found) + 1];
    if (next) {
      this.trying ??= { from: this.found, fps };
      this.use(next);
    } else if (this.trying) {
      this.use(this.trying.from);
      this.trying = null;
      this.settled = true;
    }
  },

  use(name) {
    this.found = name;
    try { localStorage.setItem(GRAPHICS_STORAGE_KEY, name); } catch (e) {}
    fitResolution(); // sketch.js
  },
};
