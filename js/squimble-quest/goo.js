// goo: the stuff something that's melting leaves on the floor. it's part of the map, not of whoever dropped it:
// a thin sheet of liquid, so deep on each art px, that whoever's oozing (an enemy's oozes, enemies.js) only pours
// into. it finds its own way from there: it creeps out from where it's deep to where it isn't, held up by how rough
// the floor is, so its edges come out lobed and it's never the same twice. walls and liquids stop it.
// then it thins out, loses its shine in patches and dries to a stain, which soaks away in the end.
//
// it's painted on the map's scorch picture (fire.js), like paint and burn marks (Marks in guns.js), so it's under
// everyone and lit like the floor it's on. a water gun washes it off. walking
// through it while it's wet treads it about (tread(), from Character.footstep()).
//
// pour() adds some, splash() throws drops off a hit, burst() is a whole body's worth, and update() (sketch.js)
// moves it all along. only for show: it never changes the game

const GOO = {
  // seconds between steps of it creeping, how much of what's over a px's hold moves on each step, and the most
  // steps a frame, so a slow one doesn't have a pile to catch up on. the tiles take `turns`, so they never all fall
  // on one frame
  step: 1 / 15, creep: 0.17, most: 3, turns: 4,
  // seconds between looks at how a patch that's stopped moving is drying
  look: 0.7,
  // how deep it sits without going anywhere: this much, up to `rough` more where the floor holds it, in patches
  // about `patch` px across. less than `still` moving and it's stopped
  hold: 0.16, rough: 0.62, patch: 5, still: 0.004,
  // the least that shows, where it's thick enough to hide the floor, and where it stands up with an edge
  film: 0.08, body: 0.34, thick: 0.62,
  // seconds it stays wet, and the last part of that it goes off in patches over
  wet: 26, drying: 12,
  // seconds the stain's there once it's dry, and how long it takes to go: paler in patches, thin parts first
  stain: 25, soaking: 20, pale: [0.75, 0.5, 0.25],
  // how far from a liquid it's washed off, at most, art px
  bank: 9,
  // how deep it can get
  deepest: 1.7,
  // the parts of it, all a bit see-through, so the floor's own lines and marks show in it
  wetTones: { film: 'rgba(74, 24, 36, 0.5)', rim: 'rgba(48, 18, 30, 0.92)', body: 'rgba(92, 38, 50, 0.86)', thick: 'rgba(114, 55, 63, 0.93)', lit: '#935459', shine: '#d9aa9b' },
  dryTones: { film: 'rgba(56, 22, 32, 0.4)', rim: 'rgba(44, 20, 30, 0.8)', body: 'rgba(68, 30, 41, 0.76)', thick: 'rgba(80, 40, 49, 0.84)', lit: 'rgba(80, 40, 49, 0.84)', shine: 'rgba(80, 40, 49, 0.84)' },
  // oozing: how deep a drop is, drops a second lying still and for every px it's dragged, and how far behind its
  // middle and to each side they come out, art px. most are small: sizes are the least and most across
  drop: 0.62, idle: 1.6, dragged: 0.17, behind: 9, long: 11, wide: 9, sizes: [2, 9],
  // the smear it's dragged along on: how deep at most, how much of its width is bare, and how many px long and wide
  // its streaks are
  smear: 0.62, bare: 0.2, streak: [26, 2.4],
  // it doesn't come evenly: over about `spell` px it goes from a trickle to a gush, wandering up to `stray` px off
  // to each side as it does. every `reach` px or so a hand's put down out to one side
  spell: 17, stray: 3.5, reach: 19,
  // steps someone carries it for once they've trodden in it, and how wet their print is to begin with
  steps: 7, print: 0.5,
};

const Goo = {
  // map -> { tiles: 'col,row' -> tile, awake: Set of the tiles with any in }. a tile is a TILE of art px:
  // deep, dries (when each px is dry), tone (what's painted there now), stirred (something's moved since its last
  // step) and look (when it's next painted anyway)
  sheets: new WeakMap(),
  // drops in the air: { map, x, y, size, deep, in (seconds) }
  drops: [],
  time: 0,
  left: 0,
  turn: 0,

  tile(map, col, row, make) {
    let sheet = this.sheets.get(map);
    if (!sheet) {
      if (!make) return null;
      this.sheets.set(map, sheet = { tiles: new Map(), awake: new Set() });
    }
    const key = `${col},${row}`;
    let t = sheet.tiles.get(key);
    if (!t && make) {
      const n = TILE / ART_SCALE;
      const x = (col + 0.5) * TILE;
      const y = (row + 0.5) * TILE;
      const kind = map.get(col, row);
      const open = Boolean(kind) && !kind.liquid && !kind.pit && !kind.cliff && !Arrow.prototype.wall(map, x, y); // weapons.js
      sheet.tiles.set(key, t = { col, row, open, deep: new Float32Array(n * n), dries: new Float32Array(n * n), tone: new Array(n * n).fill(null), stirred: true, look: 0 });
      t.shore = open ? this.shore(map, col, row) : null;
    }
    return t ?? null;
  },

  // which px of a tile beside a liquid it washes off, a ragged strip along the bank, or null if it's not beside one
  shore(map, col, row) {
    const n = TILE / ART_SCALE;
    const wet = (dx, dy) => map.get(col + dx, row + dy)?.liquid;
    const [left, right, up, down] = [wet(-1, 0), wet(1, 0), wet(0, -1), wet(0, 1)];
    if (!left && !right && !up && !down) return null;
    return Array.from({ length: n * n }, (_, i) => {
      const [x, y] = [i % n, Math.floor(i / n)];
      const off = Math.min(left ? x : n, right ? n - 1 - x : n, up ? y : n, down ? n - 1 - y : n);
      return off < GOO.bank * this.holds(col * n + x, row * n + y);
    });
  },

  // where art px ax, ay is in its tile's lists
  spot(ax, ay) {
    const n = TILE / ART_SCALE;
    return (((ay % n) + n) % n) * n + (((ax % n) + n) % n);
  },

  // how deep it is on art px ax, ay, from the world's 0, 0
  depth(map, ax, ay) {
    const n = TILE / ART_SCALE;
    const t = this.tile(map, Math.floor(ax / n), Math.floor(ay / n), false);
    return t ? t.deep[this.spot(ax, ay)] : 0;
  },

  isWet(map, ax, ay) {
    const n = TILE / ART_SCALE;
    const t = this.tile(map, Math.floor(ax / n), Math.floor(ay / n), false);
    const i = this.spot(ax, ay);
    return Boolean(t) && t.deep[i] > GOO.body && t.dries[i] - this.time > GOO.drying;
  },

  // adds some to art px ax, ay, that'll be dry by `dries`. false if there's no floor there for it
  add(map, ax, ay, deep, dries = this.time + GOO.wet) {
    const n = TILE / ART_SCALE;
    const t = this.tile(map, Math.floor(ax / n), Math.floor(ay / n), true);
    if (!t.open) return false;
    const i = this.spot(ax, ay);
    if (t.shore?.[i]) return false;
    t.deep[i] = Math.min(GOO.deepest, t.deep[i] + deep);
    t.dries[i] = Math.max(t.dries[i], dries);
    t.stirred = true;
    this.sheets.get(map).awake.add(t);
    return true;
  },

  // a drop `size` art px across at world x, y, deepest in the middle. it's lumpy, and flatter up
  // the screen, or drawn out along drag ({ x, y }, one of them 1 or -1) if it was dragged
  pour(map, x, y, size, deep = GOO.drop, drag = null) {
    if (!map?.cols) return;
    const cx = x / ART_SCALE;
    const cy = y / ART_SCALE;
    const r = size / 2;
    const wide = drag?.x ? 0.5 : 1;
    const tall = drag?.y ? 0.55 : 1.3;
    const lean = Math.random() * Math.PI * 2;
    for (let ay = Math.floor(cy - r * 2); ay <= cy + r * 2; ay++) {
      for (let ax = Math.floor(cx - r * 2); ax <= cx + r * 2; ax++) {
        const dx = (ax + 0.5 - cx) * wide;
        const dy = (ay + 0.5 - cy) * tall;
        const out = Math.hypot(dx, dy) / (r * (1 + 0.22 * Math.sin(Math.atan2(dy, dx) * 2 + lean)));
        if (out < 1) this.add(map, ax, ay, deep * (1 - out * out * 0.7));
      }
    }
  },

  // drops thrown from world x, y towards angle, landing further off the longer they're in the air
  splash(map, x, y, angle, count = 7) {
    for (let i = 0; i < count; i++) {
      const far = randomBetween(8, 46);
      const a = angle + randomBetween(-0.55, 0.55);
      this.drops.push({ map, x: x + Math.cos(a) * far, y: y + Math.sin(a) * far * 0.7, size: randomBetween(2, 6) * (1.25 - far / 60), deep: 0.7, in: 0.08 + far / 190 });
    }
  },

  // all of a body running out over the floor at world x, y, w art px across, over `seconds`
  burst(map, x, y, w, seconds) {
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const a = Math.random() * Math.PI * 2;
      const out = Math.sqrt(Math.random()) * (0.25 + 0.75 * t) * (w / 2) * ART_SCALE;
      this.drops.push({ map, x: x + Math.cos(a) * out, y: y + Math.sin(a) * out * 0.36, size: randomBetween(4, 9), deep: 0.6, in: t * seconds });
    }
  },

  // c's running out onto the floor as it goes, `much` of it (its oozes). it comes out in fits and starts from under
  // the back half of it, more the further it's dragged itself
  ooze(c, much, dt, map) {
    if (c.dead || c.sink > 0 || c.fall || c.flung) return;
    const was = c.oozed ??= { x: c.x, y: c.y, owed: 0 };
    const moved = Math.hypot(c.x - was.x, c.y - was.y);
    const from = { x: was.x, y: was.y };
    was.x = c.x;
    was.y = c.y;
    // through a warp
    if (moved > TILE) return;
    const across = c.facing.x !== 0;
    if (moved > 0) this.smear(c, from, moved, across, much, map);
    was.owed += (GOO.idle * dt + (GOO.dragged * moved) / ART_SCALE) * much;
    const ahead = across ? { x: Math.sign(c.facing.x), y: 0 } : { x: 0, y: Math.sign(c.facing.y) || 1 };
    // the middle of what's touching the floor: its picture's drawn up the screen from its feet
    const midY = c.y + c.h / 2 - (across ? 3 : 12) * ART_SCALE;
    for (; was.owed >= 1; was.owed -= randomBetween(0.6, 1.4)) {
      const back = GOO.behind + randomBetween(-GOO.long, GOO.long);
      const side = randomBetween(-GOO.wide, GOO.wide) * (across ? 0.4 : 1);
      const x = c.x - (ahead.x * back - ahead.y * side) * ART_SCALE;
      const y = midY - (ahead.y * back * 0.7 - ahead.x * side) * ART_SCALE;
      // lying in it, it only gets so deep
      if (this.depth(map, Math.floor(x / ART_SCALE), Math.floor(y / ART_SCALE)) > GOO.thick * 1.5) continue;
      this.pour(map, x, y, lerp(...GOO.sizes, Math.random() ** 2), GOO.drop, moved > 0 ? ahead : null);
    }
  },

  // the floor c's dragged itself over since `from`, wiped with a thin, streaky layer of it: a line across it for every
  // art px it's gone, each px of that as deep as the streak it's in
  smear(c, from, moved, across, much, map) {
    if (!map?.cols) return;
    const was = c.oozed;
    const low = c.y + c.h / 2 - (across ? 3 : 8) * ART_SCALE - c.y;
    const [long, wide] = GOO.streak;
    was.gone ??= Math.random() * 1000;
    const steps = Math.ceil(moved / ART_SCALE);
    for (let k = 1; k <= steps; k++) {
      const x = (from.x + ((c.x - from.x) * k) / steps) / ART_SCALE;
      const y = (from.y + low + ((c.y - from.y) * k) / steps) / ART_SCALE;
      was.gone += moved / ART_SCALE / steps;
      // how much is coming out just here, 0 to 1
      const spell = (was.gone * GOO.patch) / GOO.spell;
      const gush = Math.min(1, Math.max(0, this.bumps(spell, 400) * 1.5 - 0.25));
      const half = GOO.wide * (across ? 0.6 : 1.1) * (0.35 + 0.65 * gush);
      const off = Math.round((this.bumps(spell * 0.8, 700) - 0.5) * 2 * GOO.stray);
      if (was.gone > (was.hand ??= was.gone + GOO.reach)) {
        was.hand += GOO.reach * randomBetween(0.6, 1.4);
        was.left = !was.left;
        this.slap(map, x, y, across, (was.left ? 1 : -1) * GOO.wide * (across ? 0.75 : 1.4));
      }
      for (let j = -Math.ceil(half); j <= half; j++) {
        // worn away towards its edges
        const streak = this.bumps((was.gone * GOO.patch) / long, (j * GOO.patch) / wide) - 0.35 * (j / half) ** 2;
        const deep = ((streak - GOO.bare) / (1 - GOO.bare)) * GOO.smear * (0.45 + 0.55 * gush) * Math.min(1, much);
        if (deep < GOO.film) continue;
        const ax = Math.floor(across ? x : x + j + off);
        const ay = Math.floor(across ? y + j + off : y);
        const there = this.depth(map, ax, ay);
        if (there < deep) this.add(map, ax, ay, deep - there);
      }
    }
  },

  // a hand put down `side` px off the middle and pulled back the way it came: a palm and a few thin fingers
  slap(map, x, y, across, side) {
    const spot = (along, out, size, deep) => {
      const [ax, ay] = across ? [x + along, y + side + out] : [x + side + out, y + along];
      this.pour(map, ax * ART_SCALE, ay * ART_SCALE, size, deep);
    };
    spot(0, 0, randomBetween(3, 5), GOO.body);
    for (let f = -1; f <= 1; f++) {
      const long = randomBetween(2, 7);
      for (let k = 0; k < long; k++) spot(k - long / 2, f * 2, 1.6, GOO.body * (1 - k / long / 2));
    }
  },

  // a foot of c's coming down (Character.footstep()): it picks some up off a wet patch, and leaves it behind over
  // the next few steps
  tread(c, map) {
    if (!this.sheets.has(map) || c.settings.oozes > 0) return;
    const x = c.x + (c.stepSide || 1) * c.settings.feetWidth * 0.25;
    const y = c.y + c.h / 2 - 3;
    if (this.isWet(map, Math.floor(x / ART_SCALE), Math.floor(y / ART_SCALE))) c.gooey = GOO.steps;
    else if (c.gooey > 0) {
      this.pour(map, x, y, 5, GOO.print * (c.gooey / GOO.steps));
      c.gooey--;
    }
  },

  // washed off round art px ax, ay by a water gun (Marks.wash())
  wash(map, ax, ay, up, down) {
    if (!this.sheets.has(map)) return;
    const n = TILE / ART_SCALE;
    for (let y = ay - up; y <= ay + down; y++) {
      for (let x = ax - WATER.wash; x <= ax + WATER.wash; x++) {
        const t = this.tile(map, Math.floor(x / n), Math.floor(y / n), false);
        const i = this.spot(x, y);
        if (!t || t.deep[i] === 0 || Math.random() > WATER.washes) continue;
        t.deep[i] = 0;
        t.stirred = true;
        this.sheets.get(map).awake.add(t);
      }
    }
  },

  // depth() for px of tile t and round it, quicker for the ones that are in it
  near(map, t) {
    const n = TILE / ART_SCALE;
    const left = t.col * n;
    const top = t.row * n;
    return (ax, ay) => (ax >= left && ay >= top && ax < left + n && ay < top + n ? t.deep[(ay - top) * n + ax - left] : this.depth(map, ax, ay));
  },

  // how much of it px ax, ay holds where it is: the floor's unevenness, the same every time. big dips with smaller
  // ones in them
  holds(ax, ay) {
    return this.bumps(ax, ay) * 0.65 + this.bumps(ax * 2.3 + 90, ay * 2.3) * 0.35;
  },

  bumps(ax, ay) {
    const at = (x, y) => arrowHash(x * 57 + y * 131, 11); // weapons.js
    const x = ax / GOO.patch;
    const y = ay / GOO.patch;
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - x0, y - y0].map((t) => t * t * (3 - 2 * t));
    return lerp(lerp(at(x0, y0), at(x0 + 1, y0), u), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), u), v);
  },

  update(dt, map) {
    this.time += dt;
    this.drops = this.drops.filter((d) => {
      d.in -= dt;
      if (d.in > 0) return true;
      this.pour(d.map, d.x, d.y, d.size, d.deep);
      return false;
    });
    const step = GOO.step / GOO.turns;
    this.left = Math.min(this.left + dt, GOO.step * GOO.most);
    for (; this.left >= step; this.left -= step) this.creep(map, (this.turn = (this.turn + 1) % GOO.turns));
  },

  // one step of the lot: what's over each px's hold goes to whichever of its neighbours are lower
  creep(map, turn) {
    const sheet = this.sheets.get(map);
    if (!sheet?.awake.size) return;
    const n = TILE / ART_SCALE;
    const awake = [...sheet.awake].filter((t) => ((t.col + t.row * 2) & (GOO.turns - 1)) === turn);
    const stirred = awake.filter((t) => t.stirred);
    for (const t of stirred) {
      t.stirred = false;
      t.look = 0;
      t.holds ??= Float32Array.from({ length: n * n }, (_, i) => GOO.hold + GOO.rough * this.holds(t.col * n + (i % n), t.row * n + Math.floor(i / n)));
      const depth = this.near(map, t);
      for (let i = 0; i < n * n; i++) {
        const over = t.deep[i] - t.holds[i];
        if (over < GOO.still) continue;
        const ax = t.col * n + (i % n);
        const ay = t.row * n + Math.floor(i / n);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const goes = Math.min(over, t.deep[i] - depth(ax + dx, ay + dy)) * GOO.creep;
          if (goes >= GOO.still && this.add(map, ax + dx, ay + dy, goes, t.dries[i])) t.deep[i] -= goes;
        }
      }
    }
    for (const t of awake) {
      if (this.time < t.look) continue;
      t.look = this.time + GOO.look * randomBetween(0.8, 1.2);
      if (this.paint(map, t) || t.stirred) continue;
      // all gone
      sheet.awake.delete(t);
      sheet.tiles.delete(`${t.col},${t.row}`);
    }
  },

  // repaints the px of tile t that look different now. gives back whether there's any left
  paint(map, t) {
    const n = TILE / ART_SCALE;
    const layer = Fires.scorchLayer(map); // fire.js
    const { ctx } = layer;
    const depth = this.near(map, t);
    // seconds till there's something to do here again: nothing changes between being dry and starting to go
    let next = Infinity;
    for (let i = 0; i < n * n; i++) {
      const ax = t.col * n + (i % n);
      const ay = t.row * n + Math.floor(i / n);
      let deep = t.deep[i];
      if (deep === 0 && !t.tone[i]) continue;
      const left = t.dries[i] - this.time;
      // how far gone it is, 0 to 1
      const gone = left < -GOO.stain ? (-left - GOO.stain) / GOO.soaking - 0.3 * (this.holds(ax + 80, ay) + Math.min(1, deep / GOO.thick)) : 0;
      if (gone > 0.4) deep = t.deep[i] = 0;
      if (deep > 0) next = Math.min(next, left > 0 ? 0 : Math.max(0, left + GOO.stain));
      const pale = gone > 0 ? Math.floor((gone / 0.4) * GOO.pale.length) : -1;
      const tone = deep < GOO.film ? null : pale >= 0 ? this.paler(this.part(depth, ax, ay, deep), pale) : (left > GOO.drying || (left > 0 && left > GOO.drying * this.holds(ax + 40, ay)) ? GOO.wetTones : GOO.dryTones)[this.part(depth, ax, ay, deep)];
      if (tone === t.tone[i]) continue;
      t.tone[i] = tone;
      ctx.clearRect(ax - map.left * n, ay - map.top * n, 1, 1);
      if (!tone) continue;
      ctx.fillStyle = tone;
      ctx.fillRect(ax - map.left * n, ay - map.top * n, 1, 1);
      layer.any = true;
    }
    if (next < Infinity) t.look = Math.max(t.look, this.time + next);
    return next < Infinity;
  },

  // dry tone `part` once it's `step` along to going (GOO.pale)
  paler(part, step) {
    this.pales ??= {};
    return (this.pales[`${part}${step}`] ??= GOO.dryTones[part].replace(/[\d.]+\)$/, (a) => `${(a.slice(0, -1) * GOO.pale[step]).toFixed(2)})`));
  },

  // which of its tones px ax, ay is. it's flat, so there's no shading over the middle of it: only a dark lower edge,
  // where it's deeper, and a glint in broken lines just inside its top edge
  part(depth, ax, ay, deep) {
    if (deep < GOO.body) return 'film';
    const inside = (dx, dy) => depth(ax + dx, ay + dy) >= GOO.body;
    if (!inside(0, 1) || !inside(1, 0)) return 'rim';
    if (inside(0, -1) && inside(-1, 0) && !(inside(0, -2) && inside(-2, 0)) && inside(1, 1) && inside(0, 3)) {
      const glint = this.bumps(ax * 0.8 + 300, ay * 0.8);
      if (glint > 0.5) return glint > 0.66 ? 'shine' : 'lit';
    }
    return deep > GOO.thick ? 'thick' : 'body';
  },
};
