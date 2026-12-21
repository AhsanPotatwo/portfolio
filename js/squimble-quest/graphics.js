// how much work goes into the picture, for slower computers: the Graphics picker in the pause menu
// (GAME_SETTINGS.graphics). nothing about how the game plays changes, only how it's lit. a new level is
// a line here, best first

const GRAPHICS_LEVELS = {
  // lightEvery: the light's worked out again every this many frames, and the last one's used in between
  // lightMargin: px it reaches past the screen, so it still covers it when the camera's moved
  // shadowed, beams: the most lights with shadows, and beams, at once (LIGHTING.maxShadowed)
  // lightSharp: light map pixels across one light pixel, at most (Lighting.sharpness())
  // plain: no bounce, dark corners or rims (0 for these lightSettings)
  // density: the most real px a game px is drawn with (fitResolution() in sketch.js)
  high: { label: 'High', lightEvery: 1, lightMargin: 0, shadowed: Infinity, beams: Infinity, lightSharp: 2, plain: false, density: 4 },
  medium: { label: 'Medium', lightEvery: 2, lightMargin: 16, shadowed: 12, beams: 12, lightSharp: 2, plain: false, density: 2 },
  low: { label: 'Low', lightEvery: 3, lightMargin: 24, shadowed: 3, beams: 4, lightSharp: 1, plain: true, density: 1 },
};
const GRAPHICS_PLAIN = { lightBounce: 0, lightCorners: 0, lightRim: 0 };

// on Automatic: it goes down a level if it's under `slow` frames a second for `over` ms, and only
// stays there if that's fast enough, or at least `better` times as fast. a browser that's holding
// every page back (a laptop saving its battery) runs the same on any of them, so that goes back to
// the best picture and stays on it
const GRAPHICS_AUTO = { slow: 48, over: 3000, better: 1.15 };
const GRAPHICS_STORAGE_KEY = 'sq-graphics';

const Graphics = {
  // the level Automatic's on
  found: 'high',
  time: 0,
  frames: 0,
  // the level it came down from and how fast that was, till it's known if it helped
  trying: null,
  // going down didn't help, so it's stopped trying
  settled: false,

  get now() {
    return GRAPHICS_LEVELS[GAME_SETTINGS.graphics] ?? GRAPHICS_LEVELS[this.found];
  },

  // starts a level up from where it ended up last time, in case that was a busy moment
  load() {
    const names = Object.keys(GRAPHICS_LEVELS);
    let saved = null;
    try { saved = localStorage.getItem(GRAPHICS_STORAGE_KEY); } catch (e) {}
    this.found = names[Math.max(0, names.indexOf(saved) - 1)];
  },

  // every frame, ms since the last one. only counts while playing, as that's what has to be smooth
  watch(ms, playing) {
    // (a long one is a tab that's been away, or something loading)
    if (GAME_SETTINGS.graphics !== 'auto' || !playing || ms > 500) {
      this.time = this.frames = 0;
      return;
    }
    this.time += ms;
    this.frames++;
    if (this.settled || this.time < GRAPHICS_AUTO.over) return;
    const fps = (this.frames * 1000) / this.time;
    this.time = this.frames = 0;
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
