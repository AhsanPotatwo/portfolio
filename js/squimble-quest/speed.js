// finds out why the game's slow on someone else's computer: the pause menu's Speed tab. it's always recording while
// you play, and there's a test that takes everyone through the same places. both go in one report (words to copy or
// save), which is only ever shared by whoever's playing. nothing's sent anywhere
//
// every frame is split into
//   work    the game's own code (draw() in sketch.js), and how much of it each of SPEED_PARTS took
//   after   the browser straight after it, which is long when there's no graphics card and it draws by itself
//   wait    the rest of the time till the next frame: the graphics card, the screen's own rate, or other programs
// so a slow frame that's mostly work is the processor's, and one that's mostly waiting is the graphics card's. the card
// can't be timed from here, which is why the test also turns things off one at a time to see what speeds up
//
// a new system to time is a line in SPEED_PARTS. speed-check.js makes sure everything named there still exists

const SPEED = {
  // seconds in each line of the timeline, and how many lines are kept
  period: 5,
  periods: 360,
  // ms a frame has to take to be a freeze, and how many times as long as the ones before it. the worst `freezes` are kept
  freeze: 50,
  times: 2.2,
  // the share of the frame rate it's aiming for that's as good as all of it
  smooth: 0.9,
  freezes: 40,
  // frames kept for when a moment's marked, and the most marks
  recent: 600,
  marks: 8,
  // the processor's timed again every this many periods, as laptops slow down when they're hot
  check: 6,
  // ms that takes on the computer the game's made on, to compare
  here: 0.7,
  // seconds between saving the report, in case the game stops without closing
  save: 30,
};
const SPEED_STORAGE_KEY = 'sq-speed-last';

// what's timed: its name, then [what it belongs to, its functions]. one inside another only counts for itself, so they
// add up. a class's are its own, and null is the page's functions. reading the clock isn't free, so something called for
// every little thing is only worth it if it's in a different part to what calls it
const SPEED_PARTS = {
  'light and shadows': [[() => Lighting, ['draw', 'drawGlow', 'peopleShadows', 'update']]],
  'light to the graphics card': [[() => GLCanvas, ['frame', 'present', 'drawWaiting']]],
  'ground tiles': [[null, ['drawWorld']], [() => TileMap.prototype, ['paintTiles']], [() => TileCache, ['paintAhead', 'paint']]],
  // SPEED_TESTED
  'walls over things': [[() => TileMap.prototype, ['drawWallsOver']]],
  'objects': [[() => TileMap.prototype, ['drawObject']], [() => GroundShade, ['draw']]],
  'liquids': [[() => Surface, ['draw', 'workOut']], [() => Wakes, ['update']]],
  'liquids: shore': [[() => Surface, ['shore', 'warmShore']]],
  'liquids: waves, melt and sheen': [[() => Surface, ['waves']]],
  'liquids: reflections': [[() => Surface, ['mirror', 'reflections', 'lightUp']]],
  'plants': [[() => Plants, ['update', 'drawFloor', 'things', 'drawBed', 'drawOpened', 'swayed']], [() => LilyPads, ['update', 'things']]],
  'people: thinking': [[() => Player.prototype, ['update']], [() => Enemy.prototype, ['update']], [() => Npc.prototype, ['update']], [() => Townsfolk, ['update']], [() => Chatter, ['update']]],
  'people: drawing': [[() => Character.prototype, ['drawBody', 'drawHeld', 'drawBehind']], [() => Player.prototype, ['drawBody', 'drawHeld', 'drawBehind']], [() => Npc.prototype, ['drawBody']], [() => Steady, ['draw']], [null, ['drawBehindOutlines']]],
  'particles': [[() => ParticleEmitters, ['update']], [() => ParticleSystem.prototype, ['update', 'drawFloor', 'drawFlyingWith']]],
  'fire': [[() => Fires, ['update', 'things', 'drawScorch']], [() => Goo, ['update']]],
  'weather, sky and mist': [[() => Atmosphere, ['update', 'draw']], [() => Rain, ['update', 'draw']], [() => Mist, ['update', 'things', 'join', 'drawGlow']], [() => Backgrounds, ['update', 'draw', 'lay']], [() => SpaceWindow, ['update']]],
  'colour finish': [[() => Grading, ['draw']]],
  'animals': [[() => Critters, ['update', 'things']], [() => Ducks, ['update', 'things']]],
  'footprints': [[() => Footprints, ['update', 'draw']]],
  'sound': [[() => Sound, ['update']], [() => SoundBlocks, ['update', 'updateCharacters', 'updateTiles', 'drive']], [() => Music, ['update']]],
  'making a sound': [[() => Sound, ['renderKey']]],
  'putting the world on screen': [[null, ['layWorld']]],
  'menus and health': [[() => UI, ['update', 'draw']], [() => Debug, ['draw']], [() => Hotbar, ['draw']], [null, ['drawHud']]],
  'going to another map': [[null, ['loadMap']]],
  'title screen and falling': [[() => TitleScreen, ['frame']], [() => Falling, ['frame']]],
  'pictures made again': [[null, ['remakePictures']]],
};
const SPEED_NAMES = Object.keys(SPEED_PARTS);
// only timed in the test, as there are so many. playing, they count as what draws them: particles, which everything standing
// is drawn in between
const SPEED_TESTED = ['walls over things'];

// where the test goes: each a map, the hour, and a tile to stand at the middle of, or [col, row]. the spawn without
const SPEED_SCENES = [
  { name: 'hub', map: 'example', hour: 13 },
  { name: 'elixir pool', map: 'example', hour: 13, tile: 'elixir', far: 90 },
  { name: 'market', map: 'marketplace', hour: 13 },
  { name: 'market at night', map: 'marketplace', hour: 22 },
  { name: 'city at night', map: 'light-city', hour: 22 },
];
// what it goes without, one at a time: [object, key, value] to put in place for it. level is the graphics level's settings
const SPEED_WITHOUT = {
  'light': () => [[Lighting, 'off', true]],
  'shadows': (level) => [[level, 'cast', false], [level, 'shadowed', 0]],
  'liquids': () => [[SURFACE, 'maxTiles', 0]],
  'plants': () => [[Plants, 'things', () => []], [Plants, 'drawFloor', () => {}]],
  'weather and colour finish': () => [[Atmosphere, 'draw', () => {}], [Grading, 'draw', () => {}]],
  'a sharp picture': (level) => [[level, 'density', 0.5]],
};
// seconds to settle and to time for each, how far it walks either side (px, or a scene's own) and how fast (px a second).
// somewhere new isn't timed till it's gone `calm` seconds without a freeze, or for `most`, since a lot's made the first
// time it's seen
const SPEED_TEST = { settle: 1.2, calm: 1, most: 6, scene: 4, level: 2.5, without: 2, far: 200, pace: 170 };

// lots of frames added up
class SpeedSum {
  constructor() {
    Object.assign(this, { frames: 0, ms: 0, work: 0, after: 0, worst: 0 });
    // how many took each number of ms, and the last is any longer
    this.gaps = new Uint32Array(301);
    this.parts = new Float64Array(SPEED_NAMES.length);
  }

  add(ms, work, after, parts) {
    this.frames++;
    this.ms += ms;
    this.work += work;
    this.after += after;
    this.worst = Math.max(this.worst, ms);
    this.gaps[Math.min(300, Math.round(ms))]++;
    for (let i = 0; i < parts.length; i++) this.parts[i] += parts[i];
  }

  get fps() {
    return this.ms ? (1000 * this.frames) / this.ms : 0;
  }

  each(key) {
    return this.frames ? this[key] / this.frames : 0;
  }

  // ms the slowest share of them took at least
  slowest(share) {
    let left = Math.max(1, Math.round(this.frames * share));
    for (let ms = 300; ms > 0; ms--) {
      left -= this.gaps[ms];
      if (left <= 0) return ms;
    }
    return 0;
  }

  // the share that took over ms
  over(ms) {
    let n = 0;
    for (let i = Math.ceil(ms); i <= 300; i++) n += this.gaps[i];
    return this.frames ? n / this.frames : 0;
  }

  // the parts that took longest, as 'name 3.2', ms a frame
  top(n) {
    const parts = [...this.parts].map((ms, i) => [SPEED_NAMES[i], ms / Math.max(1, this.frames)]);
    parts.push(['everything else', this.each('work') - parts.reduce((all, [, ms]) => all + ms, 0)]);
    return parts.filter(([, ms]) => ms >= 0.05).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, ms]) => `${name} ${ms.toFixed(1)}`).join(', ') || 'nothing much';
  }

  // what's holding it back, at a rate of `rate` frames a second
  limit(rate) {
    if (!this.frames) return 'nothing timed';
    if (this.fps >= rate * SPEED.smooth) return 'smooth';
    const ms = this.each('ms');
    const busy = this.each('work') + this.each('after') >= ms * 0.7;
    if (busy && this.each('after') < ms * 0.35) return 'PROCESSOR: the game\'s own code takes too long';
    if (busy) return 'BROWSER DRAWING: it takes long to put the picture together, usually because it isn\'t using a graphics card';
    // steady, and hardly any work: every frame's held to the same number of the screen's own
    if (this.each('work') < ms * 0.4 && this.slowest(0.1) - ms < 4 && [30, 20, 15].some((held) => Math.abs(this.fps - held) < 1.5)) return `HELD BACK at ${Math.round(this.fps)} fps: a battery or energy saver, a 30 Hz screen, or a graphics card that's only just too slow`;
    return 'GRAPHICS CARD, or another program: the game\'s code is done early and then it waits';
  }

  line() {
    return `${this.fps.toFixed(0)} fps, slowest 1% ${(1000 / this.slowest(0.01)).toFixed(0)} fps, longest ${Math.round(this.worst)} ms | each frame ${this.each('ms').toFixed(1)} ms = work ${this.each('work').toFixed(1)} + after ${this.each('after').toFixed(1)} + wait ${Math.max(0, this.each('ms') - this.each('work') - this.each('after')).toFixed(1)}`;
  }
}

const Speed = {
  // the frame being timed: { where, level, start, work, after }, or null when it doesn't count
  frame: null,
  // ms each of SPEED_PARTS has taken of it, and how much of what's being timed went on others inside it
  parts: new Float64Array(SPEED_NAMES.length),
  inside: 0,
  // named parts that aren't there any more
  missing: [],
  // every place's SpeedSum, by 'map, level'
  places: new Map(),
  // the timeline: { at, where, level, sum, about }, and the one being added to
  timeline: [],
  now: null,
  // the last frames' ms, what they're usually, the worst freezes, and how many of each cause there have been
  recent: [],
  usual: 1000 / 60,
  freezes: [],
  causes: {},
  marks: [],
  // things that happened ([seconds, words]), and how long loading took
  events: [],
  loading: [],
  // the browser's own list of long frames, with whose code it was, and how long keys and clicks took to show
  long: [],
  presses: [],
  // what the computer is, filled in as the browser says
  computer: {},
  // how busy the whole computer is (other programs too), and ms the processor check took each time
  pressure: '',
  checks: [],
  // the test that's going on: { stop, say, wait, sum, walk }, and the last one's lines
  testing: null,
  tested: null,
  // what the player typed about it, what happened to the report they asked for, and the report of the visit before this one
  notes: '',
  said: '',
  before: null,

  // once every file's in (loadGame() in sketch.js)
  start() {
    SPEED_NAMES.forEach((name, i) => {
      for (const [of, keys] of SPEED_PARTS[name]) {
        let owner = window;
        // never stops the game over something that's only for timing it
        try { if (of) owner = of(); } catch (e) { owner = {}; }
        for (const key of keys) {
          if (typeof owner?.[key] === 'function') owner[key] = this.timed(owner[key], i);
          else this.missing.push(key);
        }
      }
    });
    const draw = window.draw;
    window.draw = () => {
      this.begin();
      try {
        draw();
      } finally {
        this.end();
      }
    };
    // a message gets its turn once the browser's done with the frame
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      const { done } = this;
      if (done) done.frame.after = performance.now() - done.at;
      this.done = null;
    };
    this.port = port2;
    speedOfProcessor(); // the browser makes it quicker after the first go
    this.listen();
    this.mark('scripts');
  },

  // how long it took to get to here, while it's loading
  mark(name) {
    this.loading.push([name, performance.now()]);
  },

  timed(run, part) {
    const speed = this;
    const tested = SPEED_TESTED.includes(SPEED_NAMES[part]);
    return function () {
      if (tested && !speed.testing) return run.apply(this, arguments);
      const start = performance.now();
      const around = speed.inside;
      speed.inside = 0;
      try {
        return run.apply(this, arguments);
      } finally {
        const took = performance.now() - start;
        speed.parts[part] += took - speed.inside;
        speed.inside = around + took;
      }
    };
  },

  // what the browser says by itself. none of it's in every browser
  listen() {
    const happened = (words) => this.happened(words);
    const watch = (type, see, options = {}) => {
      if (!window.PerformanceObserver?.supportedEntryTypes?.includes(type)) return;
      new PerformanceObserver((list) => list.getEntries().forEach(see)).observe({ type, ...options });
    };
    watch('long-animation-frame', (e) => {
      const scripts = [...e.scripts].sort((a, b) => b.duration - a.duration).slice(0, 2)
        .map((s) => `${s.sourceFunctionName || s.invoker || '?'} (${String(s.sourceURL).split('/').pop().split('?')[0] || 'unknown'}) ${Math.round(s.duration)}`);
      this.long.push({ start: e.startTime, end: e.startTime + e.duration, scripts });
      if (this.long.length > 400) this.long.shift();
    });
    watch('event', (e) => {
      if (!['keydown', 'mousedown'].includes(e.name) || !this.frame) return;
      this.presses.push(e.duration);
      if (this.presses.length > 2000) this.presses.shift();
    }, { durationThreshold: 16 });
    window.addEventListener('error', (e) => happened(`ERROR ${e.message} (${String(e.filename).split('/').pop()}:${e.lineno})`));
    window.addEventListener('unhandledrejection', (e) => happened(`ERROR ${e.reason?.message ?? e.reason}`));
    for (const kind of ['warn', 'error']) {
      const say = console[kind];
      console[kind] = (...words) => {
        happened(`${kind}: ${words.map((word) => word?.message ?? word).join(' ').slice(0, 200)}`);
        say.apply(console, words);
      };
    }
    document.addEventListener('visibilitychange', () => {
      this.frame = null;
      if (document.hidden && this.testing) this.testing.stop = true;
    });
    window.addEventListener('pagehide', () => this.save(true));
    try {
      this.before = JSON.parse(localStorage.getItem(SPEED_STORAGE_KEY));
      localStorage.removeItem(SPEED_STORAGE_KEY);
    } catch (e) {}

    const { computer } = this;
    const quietly = (ask) => Promise.resolve().then(ask).catch(() => {});
    quietly(async () => {
      const { platformVersion, architecture, bitness, model } = await navigator.userAgentData.getHighEntropyValues(['platformVersion', 'architecture', 'bitness', 'model']);
      // windows 11 says it's 13 or over
      computer.system = `${navigator.userAgentData.platform} ${platformVersion} ${architecture} ${bitness} bit ${model}`.trim();
    });
    quietly(async () => {
      const battery = await navigator.getBattery();
      const tell = () => { computer.battery = `${battery.charging ? 'plugged in' : 'ON BATTERY'}, ${Math.round(battery.level * 100)}%`; };
      tell();
      battery.addEventListener('levelchange', tell);
      battery.addEventListener('chargingchange', () => { tell(); happened(`power: ${computer.battery}`); });
    });
    quietly(() => new PressureObserver((list) => {
      const { state } = list.at(-1);
      if (state !== this.pressure) happened(`whole computer's processor: ${state}`);
      this.pressure = state;
    }).observe('cpu', { sampleInterval: 2000 }));
    quietly(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      computer.card = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'none (no WebGL 2)';
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    });
  },

  // the same words over and over only count once
  happened(words) {
    const same = this.events.find((event) => event[1] === words);
    if (same) same[2]++;
    else if (this.events.length < 120) this.events.push([performance.now() / 1000, words, 1]);
  },

  // where a frame is for, or null if it doesn't count: nothing's going on behind the menu and the editors, and the
  // title screen's slowed down on purpose on the page (setPace() in sketch.js)
  where() {
    if (!mapsReady || warmingUp || Graphics.checking || document.hidden || PauseMenu.active || FormBox.active || Editor.active) return null;
    if (TitleScreen.active) return document.fullscreenElement ? 'title screen' : null;
    return Falling.now ? 'falling' : worldMap.name;
  },

  level() {
    return GAME_SETTINGS.graphics === 'auto' ? Graphics.found : GAME_SETTINGS.graphics;
  },

  begin() {
    const now = performance.now();
    const where = this.where();
    const last = this.frame;
    if (last && last.where === where) this.finish(last, now);
    this.frame = where && { where, level: this.level(), start: now, work: 0, after: 0 };
    this.parts.fill(0);
    this.inside = 0;
    if (this.testing?.walk) this.walk(now);
  },

  end() {
    const { frame, testing } = this;
    const now = performance.now();
    if (frame) {
      frame.work = now - frame.start;
      this.done = { frame, at: now };
      this.port.postMessage(0);
    }
    if (!testing?.wait) return;
    if (testing.stop) testing.wait.fail(new Error('stopped'));
    else if (now >= testing.wait.until) testing.wait.done();
  },

  // a frame's over, as the next one's starting
  finish(frame, now) {
    const ms = now - frame.start;
    const { where, level, work, after } = frame;
    if (this.testing) return this.testing.sum?.add(ms, work, after, this.parts);
    const key = `${where}, ${level}`;
    if (!this.places.has(key)) this.places.set(key, new SpeedSum());
    this.places.get(key).add(ms, work, after, this.parts);

    const line = this.now;
    if (!line || line.where !== where || line.level !== level || now - line.start > SPEED.period * 1000) {
      if (line && (line.where !== where || line.level !== level)) this.happened(`${where} on ${level}, after ${Math.round(now / 1000)} s`);
      this.nextPeriod(where, level, now);
    }
    this.now.sum.add(ms, work, after, this.parts);
    this.recent.push(ms);
    if (this.recent.length > SPEED.recent) this.recent.shift();
    if (ms >= SPEED.freeze && ms > this.usual * SPEED.times) this.froze(frame, ms, now);
    this.usual += (Math.min(ms, 250) - this.usual) * 0.05;
  },

  nextPeriod(where, level, now) {
    if (this.now) this.now.about = this.about();
    this.now = { at: now / 1000, start: now, where, level, sum: new SpeedSum(), about: '' };
    this.timeline.push(this.now);
    if (this.timeline.length > SPEED.periods) this.timeline.shift();
    this.count = (this.count ?? -1) + 1;
    if (this.count % SPEED.check === 0) this.checks.push([now / 1000, speedOfProcessor()]);
    if (now - (this.saved ?? 0) > SPEED.save * 1000) this.save(false);
  },

  froze(frame, ms, now) {
    const sum = new SpeedSum();
    sum.add(ms, frame.work, frame.after, this.parts);
    const why = frame.work >= ms * 0.5 ? sum.top(1).replace(/ [\d.]+$/, '') : frame.after >= ms * 0.5 ? 'the browser, after the game' : 'waiting: graphics card, browser or another program';
    this.causes[why] = (this.causes[why] ?? 0) + 1;
    this.freezes.push({ ms, start: frame.start, end: now, where: frame.where, level: frame.level, why, sum, about: this.about() });
    if (this.freezes.length <= SPEED.freezes) return;
    this.freezes.sort((a, b) => b.ms - a.ms);
    this.freezes.pop();
  },

  // what was going on
  about() {
    if (TitleScreen.active || Falling.now) return '';
    const { lights, shadowed } = Lighting.stats;
    const bits = [
      `tile ${Math.floor(player.x / TILE)},${Math.floor(player.y / TILE)}`,
      `${Lighting.hourOn(worldMap).toFixed(1)}h`,
      `zoom ${gameCamera.zoom.toFixed(2)}`,
      `${enemies.length} enemies`, `${npcs.length} npcs`, `${Particles.list.length} particles`, `${arrows.length} shots`, `${lights} lights (${shadowed} with shadows)`,
      `${Sound.voices.length} sounds`,
    ];
    if (Surface.showing) bits.push('liquid');
    if (Rain.damp > 0) bits.push('rain or wet');
    if (InventoryScreen.active) bits.push('inventory open');
    if (Dialogue.active) bits.push('talking');
    if (this.pressure) bits.push(`computer ${this.pressure}`);
    return bits.join(', ');
  },

  // the player says it's lagging now (KEYS.lagging)
  markNow() {
    if (!this.now || this.testing) return;
    this.marks.push({ at: performance.now() / 1000, where: this.now.where, level: this.now.level, recent: [...this.recent], about: this.about() });
    if (this.marks.length > SPEED.marks) this.marks.shift();
    showMessage('Lag noted. Copy the report from Speed in the pause menu'); // hud.js
  },

  // ---------- the test ----------

  // works out how fast this computer is at the same things everyone's is, then goes back to where you were
  async test() {
    if (this.testing || TitleScreen.active || !worldMap) return;
    FormBox.close(true);
    PauseMenu.closed();
    this.said = '';
    const home = { map: worldMap.name, x: player.x, y: player.y, graphics: GAME_SETTINGS.graphics, found: Graphics.found, hour: Lighting.devHour };
    const t = this.testing = { stop: false, say: '', wait: null, sum: null, walk: null };
    const level = this.level();
    const lines = [];
    const results = [];
    const steps = SPEED_SCENES.length + Object.keys(GRAPHICS_LEVELS).length + Object.keys(SPEED_WITHOUT).length + 2;
    let step = 0;
    const say = (words) => { t.say = `Speed test ${Math.round((100 * step++) / steps)}%: ${words}. Esc stops it`; };
    const time = async (seconds) => {
      await this.wait(SPEED_TEST.settle);
      const sum = t.sum = new SpeedSum();
      await this.wait(seconds);
      t.sum = null;
      return sum;
    };
    // the worst place again, which is what the rest's compared in
    const again = async (name) => {
      say(name);
      return time(SPEED_TEST.without);
    };
    try {
      say('the screen');
      await this.wait(0.3);
      const rate = await this.screenRate();
      lines.push(`screen ${rate.toFixed(0)} Hz with nothing drawn, processor ${speedOfProcessor().toFixed(2)} ms (${SPEED.here} on the computer it's made on), filling ${speedOfFilling()} million px a second`);
      // the level it's on, held there
      GAME_SETTINGS.graphics = level;
      for (const scene of SPEED_SCENES) {
        if (!MAPS[scene.map]) continue;
        say(scene.name);
        await this.goTo(scene);
        const arriving = t.sum = new SpeedSum();
        const start = performance.now();
        for (let worst = -1; worst !== arriving.worst && performance.now() - start < SPEED_TEST.most * 1000;) {
          worst = arriving.worst;
          await this.wait(SPEED_TEST.calm);
          if (arriving.worst < SPEED.freeze) break;
        }
        const sum = await time(SPEED_TEST.scene);
        results.push({ scene, sum });
        lines.push(`${scene.name} (${level}): ${sum.line()}`, `    ${sum.limit(playingRate)}`, `    ${sum.top(9)}`, `    arriving there: longest frame ${Math.round(arriving.worst)} ms, mostly ${arriving.top(3)} (each frame's average)`);
      }
      const worst = results.reduce((a, b) => (b.sum.each('ms') + b.sum.each('work') > a.sum.each('ms') + a.sum.each('work') ? b : a));
      await this.goTo(worst.scene);
      lines.push('', `the slowest was ${worst.scene.name}. there, on each graphics level:`);
      for (const name of Object.keys(GRAPHICS_LEVELS)) {
        say(`${GRAPHICS_LEVELS[name].label} graphics`);
        GAME_SETTINGS.graphics = name;
        fitResolution(); // sketch.js
        const sum = await time(SPEED_TEST.level);
        lines.push(`${name}: ${sum.line()}`, `    ${sum.top(5)}`);
      }
      GAME_SETTINGS.graphics = level;
      fitResolution();
      const { noCard } = GRAPHICS_LEVELS[level];
      const settings = noCard && !(LIGHTING.gpu && GLCanvas.on()) ? noCard : GRAPHICS_LEVELS[level];
      const before = await again('everything on');
      const without = [];
      for (const [name, changes] of Object.entries(SPEED_WITHOUT)) {
        const undo = changes(settings).map(([of, key, value]) => {
          const had = Object.hasOwn(of, key);
          const was = of[key];
          of[key] = value;
          return () => { if (had) of[key] = was; else delete of[key]; };
        });
        t.undo = () => undo.forEach((put) => put());
        fitResolution();
        without.push([name, await again(`without ${name}`)]);
        t.undo();
        t.undo = null;
        fitResolution();
      }
      const after = await again('everything on again');
      const all = new SpeedSum();
      for (const key of ['frames', 'ms', 'work', 'after']) all[key] = before[key] + after[key];
      lines.push('', `there on ${level}, going without one thing at a time (ms a frame it saves, and of that the game's own work):`);
      lines.push(`everything on: ${before.line()}`, `and again after: ${after.line()}`, `(so anything under ${Math.max(1, Math.abs(before.each('ms') - after.each('ms'))).toFixed(0)} ms could be chance)`);
      for (const [name, sum] of without) lines.push(`without ${name}: ${(all.each('ms') - sum.each('ms')).toFixed(1)} (${(all.each('work') - sum.each('work')).toFixed(1)}), ${sum.fps.toFixed(0)} fps`);
      this.tested = { lines, short: `Last test: ${worst.sum.fps.toFixed(0)} fps in the slowest place, the ${worst.scene.name}`, limit: `slowest in the ${worst.scene.name}, ${worst.sum.line()}. ${worst.sum.limit(playingRate)}` };
    } catch (e) {
      if (!t.stop) console.error("The speed test couldn't finish:", e);
      this.tested = { lines: [...lines, `(it didn't finish: ${e.message})`], short: t.stop ? 'The test was stopped early' : "The test couldn't finish", limit: 'the test was stopped early' };
    }
    t.undo?.();
    GAME_SETTINGS.graphics = home.graphics;
    Lighting.devHour = home.hour;
    if (worldMap.name !== home.map) loadMap(home.map);
    player.x = home.x;
    player.y = home.y;
    Warps.arrived(player, worldMap);
    gameCamera.snap();
    Graphics.found = home.found;
    fitResolution();
    this.testing = null;
    this.frame = null;
    hudMessage = null; // hud.js
    PauseMenu.open('Speed');
    setPace();
  },

  // that many seconds of frames, or it throws if it's been stopped
  wait(seconds) {
    const t = this.testing;
    return new Promise((done, fail) => { t.wait = { until: performance.now() + seconds * 1000, done, fail }; }).finally(() => { t.wait = null; });
  },

  async goTo(scene) {
    const t = this.testing;
    t.walk = null;
    const start = performance.now();
    // the game carries on here while it loads
    if (!Regions.ready(scene.map)) await Regions.load(scene.map); // falling.js
    if (t.stop) throw new Error('stopped');
    const took = performance.now() - start;
    if (took > 50) this.happened(`test: ${scene.map}'s pictures took ${Math.round(took)} ms`);
    if (worldMap.name !== scene.map) loadMap(scene.map);
    Lighting.devHour = scene.hour;
    const at = scene.tile ? middleOfTiles(worldMap, scene.tile) : scene.at && { x: (scene.at[0] + 0.5) * TILE, y: (scene.at[1] + 0.5) * TILE };
    const { x, y } = at ?? worldMap.spawn;
    t.walk = { x, y, far: scene.far ?? SPEED_TEST.far, from: performance.now() };
    this.walk(t.walk.from);
    gameCamera.snap();
  },

  // along and back, by the clock, so a slow computer sees the same as a fast one
  walk(now) {
    const { x, y, far, from } = this.testing.walk;
    const gone = (((now - from) / 1000) * SPEED_TEST.pace + far) % (far * 4);
    player.x = x + (gone < far * 2 ? gone - far : far * 3 - gone);
    player.y = y;
  },

  // frames a second the browser gives with nothing to draw, which the game can't beat
  async screenRate() {
    noLoop();
    const times = [];
    while (times.length < 50) times.push(await new Promise((done) => requestAnimationFrame(done)));
    loop();
    this.frame = null;
    const gaps = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => a - b);
    return 1000 / gaps[24];
  },

  // ---------- the report ----------

  // kept in the browser for the next visit, in case this one ends in a crash. closed is false till the page closes properly
  save(closed) {
    this.saved = performance.now();
    if (!this.places.size) return;
    try { localStorage.setItem(SPEED_STORAGE_KEY, JSON.stringify({ closed, when: Date.now(), report: this.playLines(12, 24).join('\n') })); } catch (e) {}
  },

  report() {
    const list = (title, lines) => (lines.length ? ['', `== ${title} ==`, ...lines] : []);
    return [
      `SQUIMBLE QUEST SPEED REPORT, ${new Date().toISOString().slice(0, 16)}`,
      this.notes ? `The player says: ${this.notes}` : 'The player wrote nothing',
      ...list('In short', this.shortLines()),
      ...list('Computer', this.computerLines()),
      ...this.playLines(25, 60),
      ...list('Speed test', this.tested?.lines ?? ['not run']),
      ...list('What happened (seconds in)', this.events.map(([at, words, times]) => `${at.toFixed(0)}: ${words}${times > 1 ? ` (x${times})` : ''}`)),
      ...list('Loading (seconds)', [this.loading.map(([name, ms]) => `${name} ${(ms / 1000).toFixed(1)}`).join(', ')]),
      ...(this.before ? list(`The visit before, ${new Date(this.before.when).toISOString().slice(0, 16)}, which ${this.before.closed ? 'closed properly' : 'STOPPED WITHOUT CLOSING, so it might have crashed'}`, [this.before.report]) : []),
      '',
    ].join('\n');
  },

  shortLines() {
    const played = [...this.places].sort((a, b) => b[1].ms - a[1].ms);
    const enough = played.filter(([, sum]) => sum.ms > 5000);
    const slow = enough.filter(([, sum]) => sum.fps < playingRate * SPEED.smooth).sort((a, b) => a[1].fps - b[1].fps);
    const lines = [];
    if (/swiftshader|llvmpipe|basic render|software|none/i.test(this.computer.card ?? '')) lines.push('NO GRAPHICS CARD IN USE: the browser is drawing everything with the processor (hardware acceleration might be off in its settings)');
    if (/BATTERY/.test(this.computer.battery ?? '')) lines.push('on battery, which slows most laptops down');
    if (slow.length) for (const [name, sum] of slow.slice(0, 3)) lines.push(`slow in ${name}: ${sum.fps.toFixed(0)} fps. ${sum.limit(playingRate)}. longest parts: ${sum.top(4)}`);
    else lines.push(enough.length ? 'normal play was smooth on the whole' : 'not much normal play yet');
    const freezes = Object.entries(this.causes).sort((a, b) => b[1] - a[1]);
    if (freezes.length) lines.push(`freezes: ${freezes.map(([why, n]) => `${n} from ${why}`).join(', ')}`);
    const times = this.checks.map(([, ms]) => ms);
    if (times.length > 3 && Math.min(...times.slice(-3)) > Math.min(...times) * 1.4) lines.push('the processor got slower as it went on, like a laptop that is hot or saving power');
    if (this.events.some(([, words]) => /processor: (serious|critical)/.test(words))) lines.push('the whole computer was very busy at times, which could be other programs');
    if (this.tested) lines.push(`test: ${this.tested.limit}`);
    return lines;
  },

  computerLines() {
    const { card, system, battery } = this.computer;
    const canvas = drawingContext.canvas;
    const presses = [...this.presses].sort((a, b) => a - b);
    const audio = Sound.ctx;
    const memory = performance.memory;
    return [
      `graphics card: ${card ?? 'unknown'}`,
      `lighting on the card: ${LIGHTING.gpu && GLCanvas.on() ? 'yes' : 'NO'}`,
      `processor: ${navigator.hardwareConcurrency} threads, memory: ${navigator.deviceMemory ?? '?'} GB (8 means 8 or more)`,
      `system: ${system ?? navigator.platform}`,
      `browser: ${navigator.userAgent}`,
      `power: ${battery ?? 'unknown'}`,
      `screen: ${screen.width} x ${screen.height} at ${devicePixelRatio}, drawn ${canvas.width} x ${canvas.height}, aiming for ${playingRate.toFixed(0)} fps, ${document.fullscreenElement ? 'full screen' : 'not full screen'}`,
      `graphics setting: ${GAME_SETTINGS.graphics}, on ${this.level()} now, the loading test picked ${Graphics.best}`,
      `processor check, ms at seconds in (${SPEED.here} on the computer it's made on): ${this.checks.slice(-40).map(([at, ms]) => `${ms.toFixed(2)}@${at.toFixed(0)}`).join(' ')}`,
      `whole computer busy: ${this.pressure || 'unknown'}`,
      memory ? `page's memory: ${Math.round(memory.usedJSHeapSize / 1e6)} of ${Math.round(memory.jsHeapSizeLimit / 1e6)} MB` : '',
      presses.length ? `keys and clicks to screen: usually ${presses[presses.length >> 1]} ms, slowest tenth ${presses[Math.floor(presses.length * 0.9)]} ms` : '',
      audio ? `audio: ${audio.state}, ${Math.round(((audio.baseLatency ?? 0) + (audio.outputLatency ?? 0)) * 1000)} ms late` : '',
      `game from ${document.lastModified}${this.missing.length ? `, not timed: ${this.missing.join(', ')}` : ''}`,
    ].filter(Boolean);
  },

  // normal play: each place, the worst freezes, what was marked and the timeline
  playLines(freezes, periods) {
    if (this.now) this.now.about ||= this.about();
    const lines = ['', '== Normal play =='];
    for (const [name, sum] of [...this.places].sort((a, b) => b[1].ms - a[1].ms)) {
      lines.push(`${name}, ${Math.round(sum.ms / 1000)} s: ${sum.line()}`);
      lines.push(`    ${(sum.over((1000 / playingRate) * 1.5) * 100).toFixed(1)}% of frames late, ${(sum.over(50) * 100).toFixed(1)}% over 50 ms. ${sum.limit(playingRate)}`, `    ${sum.top(12)}`);
    }
    if (!this.places.size) lines.push('none yet');
    if (this.freezes.length) lines.push('', '== Worst freezes ==', ...Object.entries(this.causes).map(([why, n]) => `${n} x ${why}`));
    for (const f of [...this.freezes].sort((a, b) => b.ms - a.ms).slice(0, freezes)) {
      const code = this.long.filter((l) => l.start < f.end && l.end > f.start).flatMap((l) => l.scripts);
      lines.push(`${Math.round(f.ms)} ms at ${(f.start / 1000).toFixed(0)} s in ${f.where}, ${f.level}: work ${Math.round(f.sum.work)}, after ${Math.round(f.sum.after)} | ${f.sum.top(4)} | ${f.about}${code.length ? ` | browser says ${code.join(', ')}` : ''}`);
    }
    if (this.marks.length) lines.push('', '== The player said it lagged here (ms each of the frames before took) ==');
    for (const m of this.marks) lines.push(`${m.at.toFixed(0)} s, ${m.where}, ${m.level}, ${m.about}`, `    ${inRuns(m.recent)}`);
    const line = ({ at, where, level, sum, about }) => `${at.toFixed(0)} s ${where}, ${level}: ${sum.fps.toFixed(0)} fps, longest ${Math.round(sum.worst)}, work ${sum.each('work').toFixed(1)}, after ${sum.each('after').toFixed(1)} | ${sum.top(3)} | ${about}`;
    const last = this.timeline.slice(-periods);
    const slow = this.timeline.slice(0, -periods).filter(({ sum }) => sum.frames > 20).sort((a, b) => a.sum.fps - b.sum.fps).slice(0, 15).sort((a, b) => a.at - b.at);
    if (slow.length) lines.push('', `== Slowest ${SPEED.period} seconds before those below ==`, ...slow.map(line));
    if (last.length) lines.push('', `== The latest play, ${SPEED.period} seconds each ==`, ...last.map(line));
    return lines;
  },

  async copy() {
    try {
      await navigator.clipboard.writeText(this.report());
      this.said = 'Copied. Paste it in a message to send it';
    } catch (e) {
      // some browsers only let a real click do it
      this.download();
    }
  },

  download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([this.report()], { type: 'text/plain' }));
    link.download = 'squimble-quest-speed.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    this.said = 'Saved as squimble-quest-speed.txt in your downloads';
  },
};

// numbers the same in a row as one: 17x40 33 17x3
function inRuns(numbers) {
  const runs = [];
  for (const n of numbers.map(Math.round)) {
    // a ms either way is the clock, not the game
    if (runs.length && Math.abs(runs.at(-1)[0] - n) <= 1) runs.at(-1)[1]++;
    else runs.push([n, 1]);
  }
  return runs.map(([n, times]) => (times > 1 ? `${n}x${times}` : n)).join(' ');
}

// ms for the same sums on any computer, the best of a few goes so nothing else gets counted
function speedOfProcessor() {
  let best = Infinity;
  for (let go = 0; go < 3; go++) {
    const start = performance.now();
    let n = 1;
    for (let i = 0; i < 600000; i++) n = (Math.imul(n, 1103515245) + 12345 + (i & 7)) | 0;
    speedOfProcessor.kept = n; // or the browser sees it's for nothing and leaves it out
    best = Math.min(best, performance.now() - start);
  }
  return best;
}

// million px a second the browser can lay see-through pictures over each other at, as the game does
function speedOfFilling() {
  const [w, h, times] = [1920, 1080, 150];
  const picture = Object.assign(document.createElement('canvas'), { width: w, height: h });
  picture.getContext('2d').fillRect(0, 0, w, h);
  let took = 0;
  // the first go is only to have it ready. a new canvas each time, as browsers stop using the card for one that's read twice
  for (const layers of [1, times]) {
    const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
    ctx.globalAlpha = 0.1;
    const start = performance.now();
    for (let i = 0; i < layers; i++) ctx.drawImage(picture, 0, 0);
    // reading it back waits till they're all really done
    ctx.getImageData(0, 0, 1, 1);
    took = performance.now() - start;
  }
  return Math.round((w * h * times) / 1000 / Math.max(0.1, took));
}

// the middle of every tile of a kind, in px, or null without any
function middleOfTiles(map, name) {
  const { left, right, top, bottom } = map.bounds();
  let [x, y, n] = [0, 0, 0];
  for (let row = Math.floor(top / TILE); row < bottom / TILE; row++) {
    for (let col = Math.floor(left / TILE); col < right / TILE; col++) {
      if (map.get(col, row) !== TILE_TYPES[name]) continue;
      x += (col + 0.5) * TILE;
      y += (row + 0.5) * TILE;
      n++;
    }
  }
  return n ? { x: x / n, y: y / n } : null;
}
