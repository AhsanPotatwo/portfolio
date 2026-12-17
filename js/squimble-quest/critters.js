// little animals on outside maps with plants: butterflies going from flower to flower, birds that come down
// to peck about and fly off when anyone's near, fireflies over the grass after dark. some you only hear:
// birds singing in the trees by day, and crickets in the grass at night that hush as you come up. they're only
// for show: nothing can hit them, they aren't saved, and the editor hides them. no flowers on a map, no
// butterflies, no trees, no birdsong, and no plants at all, none of them. nothing sings in an area with a look
// of its own (atmosphere.js), so a graveyard's quiet
//
// shortcut: they ignore walls and the weather. worth doing if a map with plants gets either

const CRITTERS = {
  // the most butterflies about, and flowering plants for each one
  butterflies: 9,
  flowersEach: 5,
  // px a second, how high over the floor they fly (px), how close someone gets before they're off, and the
  // seconds they sit on a flower, from and to
  flutterSpeed: 46,
  flutterHigh: 30,
  shy: 44,
  sits: [2, 7],
  // how many birds come down together, the seconds between a lot leaving and the next, how near someone
  // gets before they go, and px a second flying
  flock: [2, 4],
  birdsEvery: [8, 20],
  startled: 92,
  // plants taller than this (art px) they won't land in
  hides: 9,
  birdSpeed: 210,
  // fireflies a second over a screen of plants on a dark night
  fireflies: 5,
  // birdsong (sounds/): how many sing at once, what they sing, how loud, how many times one does before it stops,
  // the seconds between, and the seconds till another starts up somewhere else
  singers: 2,
  songs: ['bird-call', 'bird-warble', 'bird-trill', 'dove'],
  songVolume: 0.6,
  phrases: [2, 5],
  singEvery: [3, 6.5],
  singerEvery: [4, 14],
  // crickets: how many, how loud, the seconds between chirps (each its own), how near someone gets before one
  // hushes, how long for, and its chance of stopping for that long after any chirp anyway
  crickets: 4,
  cricketVolume: 0.35,
  chirpEvery: [0.7, 1.15],
  hush: 80,
  hushFor: [3, 7],
  rests: 0.05,
  // how near and far from you what you hear is, px
  heard: [110, 420],
};

// their pictures, a picture px a letter. wings open, half shut and shut, and a bird standing, pecking and
// flapping (wings up, then down), facing right
const CRITTER_ART = {
  butterfly: [['ww.ww', 'wvbvw', '.vbv.', '.v.v.'], ['.w.w.', '.wbw.', '.vbv.', '.....'], ['..w..', '..bw.', '..bv.', '.....']],
  bird: [
    ['....hh..', '...hheh.', 'b.hhhhyy', 'bbbccc..', '.bbccc..', '...l.l..'],
    ['........', 'b.......', 'bbbb....', '.bbbhhh.', '..ccheh.', '...l.lyy'],
    ['..bb....', '..bbb...', '...bbhh.', 'bbbbhheh', '..ccchyy', '........'],
    ['........', '.....hh.', 'bbbbhheh', '..bbchyy', '..bbb...', '..bb....'],
  ],
};
// the colours they come in: wings light and dark and body, and back, head, chest, eye, beak and legs
const CRITTER_COLOURS = {
  butterfly: [
    { w: '#fffdf4', v: '#e3dcc8', b: '#4a4038' }, { w: '#ffd94f', v: '#e59f2c', b: '#4a3520' },
    { w: '#86c5f4', v: '#4c86d0', b: '#2d3350' }, { w: '#ff9d4d', v: '#c8552b', b: '#40241a' },
  ],
  bird: [
    { b: '#7a5436', h: '#95643b', c: '#ecd9b8', e: '#241a14', y: '#e0a33c', l: '#5a3d27' },
    { b: '#4c79a8', h: '#3a5f8a', c: '#f3d878', e: '#16202c', y: '#3b3f48', l: '#3b3f48' },
  ],
};

const Critters = {
  map: null,
  butterflies: [],
  birds: [],
  // the map's flowering plants, out of the list they were found in (Plants.index)
  flowers: [],
  flowersIn: null,
  // seconds till more birds come
  wait: 3,
  // the ones you hear: { x, y, rate, wait (seconds till it's next), ... }
  singers: [],
  crickets: [],

  // every frame the game runs (sketch.js), after the plants, which know what's growing on map
  update(dt, map, view) {
    if (this.map !== map) Object.assign(this, { map, butterflies: [], birds: [], wait: 3, singers: [], crickets: [] });
    const plants = Plants.index?.map === map ? Plants.index.plants : [];
    if (Editor.active || !plants.length || !PLACES[placeOf(map)].weather) return;
    const people = [player, ...enemies, ...npcs].map((c) => ({ x: c.x, y: c.y + c.h / 2 }));
    const night = Lighting.darkness;
    // found once, and again if what's planted changes
    if (this.flowersIn !== plants) Object.assign(this, { flowersIn: plants, flowers: plants.filter((obj) => OBJECT_TYPES[obj.type].plant.grows === 'flowers') });
    this.flutter(dt, this.flowers, people, night > 0.6);
    this.flockAbout(dt, map, view, plants, people, night > 0.4);
    this.sing(dt, map, night > 0.4);
    this.chirp(dt, map, plants, people, night > 0.4);
    if (night > 0.5 && Plants.shown.length && Math.random() < CRITTERS.fireflies * Math.min(1, Plants.shown.length / 120) * dt) {
      const bed = Plants.shown[Math.floor(Math.random() * Plants.shown.length)];
      Particles.burst('fireflies', (bed.x0 + Math.random() * 16) * ART_SCALE, bed.y1 * ART_SCALE);
    }
  },

  // is anyone within r px of x, y?
  near: (people, x, y, r) => people.some((p) => Math.hypot(p.x - x, p.y - y) < r),

  // ---------- butterflies ----------

  flutter(dt, flowers, people, asleep) {
    const most = Math.min(CRITTERS.butterflies, Math.ceil(flowers.length / CRITTERS.flowersEach));
    const pick = () => {
      const obj = flowers[Math.floor(Math.random() * flowers.length)];
      return { x: (obj.col + randomBetween(0.2, 0.8)) * TILE, y: (obj.row + randomBetween(0.4, 0.9)) * TILE, high: OBJECT_TYPES[obj.type].plant.height[1] * ART_SCALE };
    };
    while (this.butterflies.length < most) {
      const to = pick();
      const colours = CRITTER_COLOURS.butterfly;
      this.butterflies.push({ x: to.x, y: to.y, z: to.high, to, sit: randomBetween(0, CRITTERS.sits[1]), seed: Math.random() * 100, t: 0, colours: colours[this.butterflies.length % colours.length] });
    }
    this.butterflies.length = most;
    for (const b of this.butterflies) {
      b.t += dt;
      if (b.sit > 0) {
        // asleep on its flower all night
        if (!asleep) b.sit -= dt;
        const scared = this.near(people, b.x, b.y, CRITTERS.shy);
        if (b.sit > 0 && !scared) continue;
        b.sit = 0;
        // mostly the next flower over, sometimes right across the map, and well away from whoever scared it
        const choices = Array.from({ length: 8 }, pick).filter((to) => !this.near(people, to.x, to.y, CRITTERS.shy * 1.5));
        choices.sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y));
        b.to = choices[Math.random() < 0.8 ? 0 : choices.length - 1] ?? pick();
      }
      const dx = b.to.x - b.x;
      const dy = b.to.y - b.y;
      const far = Math.hypot(dx, dy);
      const step = CRITTERS.flutterSpeed * dt;
      if (far <= step + 1 && Math.abs(b.z - b.to.high) < 3) {
        Object.assign(b, { x: b.to.x, y: b.to.y, z: b.to.high, sit: randomBetween(...CRITTERS.sits) });
        continue;
      }
      // a wandering line there, steadier as it gets close, bobbing with its flapping and coming down to land
      const stray = Math.min(1, far / 60);
      const a = Math.atan2(dy, dx) + (fireNoise(b.t * 1.7, b.seed, 71) - 0.5) * 3.4 * stray; // fire.js
      b.x += Math.cos(a) * Math.min(step, far);
      b.y += Math.sin(a) * Math.min(step, far);
      const high = b.to.high + (CRITTERS.flutterHigh - 10 + fireNoise(b.t * 2.3, b.seed, 72) * 24) * stray;
      b.z = approach(b.z, high, 5, dt);
    }
  },

  // ---------- birds ----------

  flockAbout(dt, map, view, plants, people, asleep) {
    if (!this.birds.length && !asleep) {
      this.wait -= dt;
      if (this.wait <= 0) this.land(map, view, plants, people);
    }
    // one going sets the rest off, a moment later
    const alarm = asleep || this.birds.some((b) => b.state !== 'up' && this.near(people, b.x, b.y, CRITTERS.startled));
    for (const b of this.birds) {
      b.t += dt;
      if (b.state === 'up') {
        // off upwards, quicker as it gets going
        b.going = Math.min(1, b.going + dt * 2.5);
        b.x += b.way * CRITTERS.birdSpeed * b.going * dt;
        b.y -= CRITTERS.birdSpeed * 0.15 * b.going * dt;
        b.z += (40 + 150 * b.going) * dt;
        continue;
      }
      if (alarm) {
        b.nerve -= dt;
        if (b.nerve <= 0) {
          const from = people.reduce((p, q) => (Math.hypot(q.x - b.x, q.y - b.y) < Math.hypot(p.x - b.x, p.y - b.y) ? q : p));
          Object.assign(b, { state: 'up', going: 0, way: Math.sign(b.x - from.x) || 1 });
          continue;
        }
      }
      if (b.state === 'down') {
        // gliding in, slower as it gets there
        b.left = Math.max(0, b.left - dt / 1.6);
        const k = b.left * b.left;
        Object.assign(b, { x: b.to.x - b.way * 260 * k, y: b.to.y, z: 190 * k });
        if (b.left === 0) Object.assign(b, { state: 'ground', next: randomBetween(0.2, 1) });
        continue;
      }
      // on the ground: looking about, then a few pecks or a hop
      b.next -= dt;
      if (b.hop > 0) {
        b.hop = Math.max(0, b.hop - dt / 0.22);
        b.x += b.way * 60 * dt;
        b.z = Math.sin(b.hop * Math.PI) * 7;
      } else if (b.next <= 0) {
        b.next = randomBetween(0.5, 2.2);
        if (Math.random() < 0.45) b.pecks = b.t + randomBetween(0.5, 1.1);
        else {
          // back towards where it came down, so they never hop off over a path or into the water
          b.way = Math.abs(b.x - b.to.x) > 12 ? Math.sign(b.to.x - b.x) : Math.random() < 0.5 ? -1 : 1;
          b.hop = 1;
        }
      }
    }
    const was = this.birds.length;
    this.birds = this.birds.filter((b) => b.z < 420);
    if (was && !this.birds.length) this.wait = randomBetween(...CRITTERS.birdsEvery);
  },

  // a few come down by a plant on screen, where there's room and nobody's about
  land(map, view, plants, people) {
    this.wait = 1;
    const obj = plants[Math.floor(Math.random() * plants.length)];
    const x = (obj.col + 0.5) * TILE;
    const y = (obj.row + 1.5) * TILE;
    if (x < view.left || x > view.right || y < view.top || y > view.bottom || this.near(people, x, y, CRITTERS.startled * 1.6)) return;
    const colours = CRITTER_COLOURS.bird[Math.floor(Math.random() * CRITTER_COLOURS.bird.length)];
    const way = Math.random() < 0.5 ? -1 : 1;
    const count = Math.round(randomBetween(...CRITTERS.flock));
    for (let i = 0; i < count; i++) {
      const to = { x: x + (i - (count - 1) / 2) * 30 + randomBetween(-6, 6), y: y + randomBetween(-14, 14) };
      const col = map.colAt(to.x);
      const row = map.rowAt(to.y);
      const tile = map.get(col, row);
      // short grass or bare ground, not anything that would hide them
      if (!tile || tile.liquid || map.isSolid(col, row) || plants.some((p) => p.col === col && p.row === row && OBJECT_TYPES[p.type].plant.height[1] > CRITTERS.hides)) continue;
      this.birds.push({ x: to.x, y: to.y, z: 190, to, way, state: 'down', left: 1 + i * 0.12, t: i * 0.07, hop: 0, pecks: 0, next: 1, nerve: randomBetween(0, 0.25), colours });
    }
  },

  // ---------- ones you only hear ----------

  // somewhere in list (objects) to hear one from, near enough to you and not in an area of its own, or null
  spotIn(list, map) {
    const [from, to] = CRITTERS.heard;
    const spots = list.map((obj) => ({ x: (obj.col + OBJECT_TYPES[obj.type].width / 2) * TILE, y: (obj.row + OBJECT_TYPES[obj.type].height) * TILE })).filter(({ x, y }) => {
      const far = Math.hypot(x - player.x, y - player.y);
      return far > from && far < to && !map.areas?.some((area) => areaAmount(area, x, y) > 0); // atmosphere.js
    });
    return spots[Math.floor(Math.random() * spots.length)] ?? null;
  },

  hear(sound, { x, y, rate }, volume, map) {
    playSound(sound, { x, y, map }, null, { rate, volume, channel: 'world' }); // sound.js
  },

  // each sings the same thing a few times over from its tree, then another starts up somewhere else
  sing(dt, map, asleep) {
    while (this.singers.length < CRITTERS.singers) this.singers.push({ wait: randomBetween(1, CRITTERS.singerEvery[0]), left: 0 });
    if (asleep) return;
    for (const s of this.singers) {
      s.wait -= dt;
      if (s.wait > 0) continue;
      if (s.left <= 0) {
        const at = this.spotIn(map.builtObjects().filter((obj) => OBJECT_TYPES[obj.type].tree), map);
        s.wait = 1;
        if (!at) continue;
        Object.assign(s, at, { song: CRITTERS.songs[Math.floor(Math.random() * CRITTERS.songs.length)], rate: randomBetween(0.9, 1.1), left: Math.round(randomBetween(...CRITTERS.phrases)) });
      }
      // never quite the same twice
      this.hear(s.song, { ...s, rate: s.rate * randomBetween(0.985, 1.015) }, CRITTERS.songVolume * randomBetween(0.75, 1), map);
      s.left--;
      s.wait = randomBetween(...(s.left > 0 ? CRITTERS.singEvery : CRITTERS.singerEvery));
    }
  },

  // each chirps away at its own speed and note, till someone's too close
  chirp(dt, map, plants, people, awake) {
    if (!awake) {
      this.crickets = [];
      return;
    }
    const far = CRITTERS.heard[1] * 1.3;
    this.crickets = this.crickets.filter((c) => Math.hypot(c.x - player.x, c.y - player.y) < far);
    if (this.crickets.length < CRITTERS.crickets) {
      const at = this.spotIn(plants, map);
      if (at) this.crickets.push({ ...at, rate: randomBetween(0.88, 1.1), every: randomBetween(...CRITTERS.chirpEvery), wait: randomBetween(0, 3) });
    }
    for (const c of this.crickets) {
      if (this.near(people, c.x, c.y, CRITTERS.hush)) c.wait = Math.max(c.wait, randomBetween(...CRITTERS.hushFor));
      c.wait -= dt;
      if (c.wait > 0) continue;
      this.hear('cricket', c, CRITTERS.cricketVolume, map);
      c.wait = Math.random() < CRITTERS.rests ? randomBetween(...CRITTERS.hushFor) : c.every * randomBetween(0.96, 1.04);
    }
  },

  // ---------- drawing ----------

  // the ones on screen as things to sort in with everyone (sketch.js), each { y, draw() }
  things(view) {
    if (Editor.active || this.map !== worldMap) return [];
    const on = (c) => c.x > view.left - TILE && c.x < view.right + TILE && c.y > view.top - TILE && c.y - c.z < view.bottom + TILE;
    return [
      // one sitting on a flower is in front of it
      ...this.butterflies.filter(on).map((b) => ({ y: b.y + TILE / 2, draw: () => this.draw('butterfly', b, b.sit > 0 ? (Math.sin(b.t * 2.2 + b.seed) > 0.3 ? 2 : 1) : [0, 1, 2, 1][Math.floor(b.t * 18) % 4], 1) })),
      // up in the air it's over the trees
      ...this.birds.filter(on).map((b) => ({ y: b.y + b.z * 2, draw: () => {
        const flying = b.state !== 'ground';
        const gliding = b.state === 'down' && b.left < 0.35 && b.left > 0.1;
        this.draw('bird', b, flying ? (gliding || Math.floor(b.t * 14) % 2 ? 2 : 3) : b.pecks > b.t && Math.floor(b.t * 7) % 2 ? 1 : 0, b.way);
      } })),
    ];
  },

  // one's picture with its feet z px over the floor at c.x, c.y, and its shadow there, on the art grid
  draw(kind, c, frame, way, shadow = true) {
    const img = critterPicture(kind, c.colours, frame, way < 0);
    const ctx = drawingContext;
    const w = img.width * ART_SCALE;
    const h = img.height * ART_SCALE;
    if (shadow && c.z < 160) {
      const s = snapBox(onArtGrid(c.x) - ART_SCALE, onArtGrid(c.y) - ART_SCALE, ART_SCALE * (kind === 'bird' ? 3 : 2), ART_SCALE); // art.js
      ctx.fillStyle = 'rgba(20, 30, 20, 0.22)';
      ctx.fillRect(s.x, s.y, s.w, s.h);
    }
    const box = snapBox(onArtGrid(c.x - w / 2), onArtGrid(c.y - c.z) - h, w, h);
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, box.x, box.y, box.w, box.h);
    ctx.imageSmoothingEnabled = smooth;
  },
};

// a frame of CRITTER_ART in colours as a little canvas, made the first time it's wanted
const critterPictures = new Map();
function critterPicture(kind, colours, frame, flipped) {
  const key = `${kind} ${Object.values(colours)} ${frame} ${flipped}`;
  let img = critterPictures.get(key);
  if (!img) {
    const rows = CRITTER_ART[kind][frame];
    img = document.createElement('canvas');
    img.width = rows[0].length;
    img.height = rows.length;
    const ctx = img.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((letter, x) => {
      if (letter === '.') return;
      ctx.fillStyle = colours[letter];
      ctx.fillRect(flipped ? img.width - 1 - x : x, y, 1, 1);
    }));
    critterPictures.set(key, img);
  }
  return img;
}
