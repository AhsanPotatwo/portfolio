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
  // worldDensity: the same for the world alone, scaled up under the text and ui (worldCanvas() in sketch.js). 0.5 is one
  // for each of the art's px, the fewest there can be. null draws it like the rest
  // noCard: what's different without a graphics card, where every px drawn costs. with one, a sharp
  // picture takes no longer than a blurry one, so only these make it blurry
  high: { label: 'High', waterEvery: 1, lightParts: false, people: true, lightEvery: 1, lightCarried: 1, lightMargin: 0, shadowed: Infinity, beams: Infinity, lightSharp: 2, plain: false, cast: true, lightCell: 0, plants: 1, particles: 1, poseEvery: 1, density: 4, worldDensity: null },
  medium: { label: 'Medium', waterEvery: 2, lightParts: false, people: true, lightEvery: 2, lightCarried: 1, lightMargin: 16, shadowed: 12, beams: 12, lightSharp: 2, plain: false, cast: true, lightCell: 0, plants: 1, particles: 1, poseEvery: 1, density: 2, worldDensity: null },
  low: { label: 'Low', waterEvery: 3, lightParts: false, people: true, lightEvery: 3, lightCarried: 2, lightMargin: 24, shadowed: 3, beams: 4, lightSharp: 2, plain: true, cast: true, lightCell: 0, plants: 0.5, particles: 0.7, poseEvery: 2, density: 2, worldDensity: 1, noCard: { lightSharp: 1, lightParts: true, people: false, lightEvery: 8, lightMargin: 64, density: 1, worldDensity: 0.5 } },
  lowest: { label: 'Lowest', waterEvery: 4, lightParts: true, people: false, lightEvery: 4, lightCarried: 4, lightMargin: 64, shadowed: 0, beams: 4, lightSharp: 1, plain: true, cast: true, lightCell: 0, plants: 0.4, particles: 0.5, poseEvery: 2, density: 2, worldDensity: 0.5, noCard: { lightSharp: 1, lightEvery: 12, beams: 0, cast: false, density: 1 } },
};
// with the camera zoomed out there's a lot more to draw, but everything on it moves fewer px of the screen, so
// things that move by themselves are worked out less often, whatever the level (Graphics.now). under `below` zoom
// it's at least these, as in the levels above, and the plants, trees and mist slow down with the zoom to `plants` of
// their usual
const GRAPHICS_FAR = { below: 0.8, waterEvery: 2, lightEvery: 2, lightCarried: 2, lightMargin: 32, poseEvery: 2, plants: 0.5 };
const GRAPHICS_PLAIN = { lightBounce: 0, lightCorners: 0, lightRim: 0 };

// on Automatic: it starts on `noGpu` at best without a graphics card (GLCanvas.start()), and goes down a
// level if it's under `slow` frames a second for `over` ms (the slowest tenth don't count, as those are
// something loading). it only stays there if that's fast enough, or at least `better` times as fast. a browser that's holding
// every page back (a laptop saving its battery) runs the same on any of them, so that goes back to
// the best picture and stays on it
const GRAPHICS_AUTO = { noGpu: 'lowest', slow: 57, over: 3000, better: 1.08 };
const GRAPHICS_STORAGE_KEY = 'sq-graphics';

const Graphics = {
  // the level Automatic's on
  found: 'high',
  // ms each frame's taken since it last looked, and the last frame, if that was a long one
  times: [],
  long: false,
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

  // starts a level up from where it ended up last time, in case that was a busy moment
  load() {
    const names = Object.keys(GRAPHICS_LEVELS);
    let saved = null;
    try { saved = localStorage.getItem(GRAPHICS_STORAGE_KEY); } catch (e) {}
    const from = Math.max(0, names.indexOf(saved) - 1);
    const best = LIGHTING.gpu && GLCanvas.start() ? 0 : names.indexOf(GRAPHICS_AUTO.noGpu);
    this.found = names[Math.max(from, best)];
  },

  // every frame, ms since the last one. only counts while playing, as that's what has to be smooth
  watch(ms, playing) {
    if (GAME_SETTINGS.graphics !== 'auto' || !playing || this.settled) {
      this.times = [];
      return;
    }
    // a long one on its own is a tab that's been away, but one after another is a very slow computer
    const alone = ms > 500 && !this.long;
    this.long = ms > 500;
    if (alone) return;
    this.times.push(ms);
    if (this.times.reduce((a, b) => a + b) < GRAPHICS_AUTO.over) return;
    const usual = this.times.sort((a, b) => a - b).slice(0, Math.ceil(this.times.length * 0.9));
    const fps = (usual.length * 1000) / usual.reduce((a, b) => a + b);
    this.times = [];
    const names = Object.keys(GRAPHICS_LEVELS);
    const next = names[names.indexOf(this.found) + 1];
    const fast = fps >= GRAPHICS_AUTO.slow;
    if (this.trying && (fast || fps >= this.trying.fps * GRAPHICS_AUTO.better)) this.trying = null;
    if (fast) return;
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
