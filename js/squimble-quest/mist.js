// low mist: fog that lies on the ground in banks, up to people's knees (a look's Low mist settings,
// atmosphere.js, for a whole map or an area like the graveyard). where fog is a sheet over the screen, this is
// in among the things on the map: a gravestone stands up out of the mist in front of it and hides the mist
// behind it, and lamps and the night light it, since it's drawn before the lighting (sketch.js).
//
// it's rows of little curtains, one behind the other. each is as tall as the mist is thick at that spot, so
// thick spots rise in humps and thin ones are bare ground. how thick is two patterns of noise drifting downwind
// at different sizes and speeds and bent by a third (thickness()), which never line up the same way twice, so
// it doesn't repeat. whoever walks through drags a gap behind them that closes over again (stir()).
//
// it's cheap: a few px in the picture for every tile, worked out a few times a second with the rows taking
// turns, all kept on one small canvas, and rows with nothing standing between them are put together small before
// they're drawn (join()). only for show, like particles.
// none stands on a wall, or it'd lie over their tops and out across the dark round a room (paint())

const MIST = {
  // world px across one of its px, and between one row and the next
  cell: 4,
  apart: 8,
  // times a second a row's worked out again, at the best graphics
  redraws: 12,
  // world px worked out past each side of the screen, so walking doesn't uncover its end
  margin: 48,
  // rows a frame made ready before they're in sight, when the camera's zooming out
  ready: 12,
  // the noise: world px before each repeats, across and down (flatter than they're wide, as the ground's seen at
  // an angle), and how fast it goes downwind, times the look's speed
  banks: { across: 1190, down: 430, speed: 0.6 },
  wisps: { across: 530, down: 194, speed: 1.5 },
  bends: { across: 390, down: 310, speed: -0.4, px: 54 },
  // the lumps along the top of a bank, and how much of its height they are
  lumps: { across: 230, down: 128, speed: 1.1, much: 0.5 },
  // how solid one row is at most. there are a few on top of each other
  solid: 0.58,
  // how far a walker's gap reaches (world px), seconds till it's closed, and how much is heaped up beside it
  gap: 26,
  closes: 5,
  heap: 0.22,
  // zoomed out (GRAPHICS_FAR in graphics.js) how thick it is gets worked out every this many px along a row, and
  // blended between. the noise is far smoother than that, so it looks the same
  far: 4,
  // how strongly it shows over the light too, so the night's sky catches it and it isn't lost in the dark
  glow: 0.3,
  // slower than this (px/s) hardly stirs it, so it closes round you when you stand still
  walking: 25,
};

// 0 to 1 from a noise picture (atmosphereField()) at u, v, where 1 is one whole picture across, blended
// between its px
function mistNoise(field, u, v) {
  const size = ATMOSPHERE_TEXTURE;
  const x = (u - Math.floor(u)) * size;
  const y = (v - Math.floor(v)) * size;
  const i = Math.floor(x) % size;
  const j = Math.floor(y) % size;
  const i2 = (i + 1) % size;
  const j2 = (j + 1) % size;
  const fx = x - Math.floor(x);
  const top = field[j * size + i] + (field[j * size + i2] - field[j * size + i]) * fx;
  const bottom = field[j2 * size + i] + (field[j2 * size + i2] - field[j2 * size + i]) * fx;
  return top + (bottom - top) * (y - Math.floor(y));
}

const Mist = {
  // seconds it's been drifting
  clock: 0,
  // the canvas every row's picture is on, and each slot of it: { row, area, x0, x1, at (clock when it was drawn) }
  canvas: null,
  slots: [],
  // the rows on screen this frame (things()), and the canvas they're put together on (join())
  shown: [],
  joined: null,
  // when the gap at each stirred spot of the map closes (clock seconds), a number every MIST.cell * 2 px
  stirred: null,

  clear() {
    this.stirred = null;
    this.slots = [];
  },

  // every frame, people are whoever's on the map
  update(dt, map, people) {
    this.clock += dt;
    if (!this.on(map).length) return;
    for (const c of people) {
      const speed = Math.hypot(c.velocity.x, c.velocity.y);
      if (!c.dead && speed > MIST.walking) this.stir(map, c.x, c.y + c.h / 2, Math.min(1, speed / 150));
    }
  },

  // what has mist here: the map's own look, and its areas'. each { a, area (null for the map), strength }
  on(map) {
    const all = [{ a: Atmosphere.showing(map), area: null, strength: 1 }];
    for (const { area, a } of Atmosphere.showingAreas(map)) all.push({ a, area, strength: area.strength / 100 });
    // it thins out as the sun comes up, down to mistDay of it
    const day = 1 - (Lighting.outside?.dark ?? 1);
    for (const one of all) one.strength *= 1 - day * (1 - (one.a?.mistDay ?? 100) / 100);
    return all.filter(({ a, strength }) => a?.mistAmount > 0 && strength > 0);
  },

  // opens a gap round feet at world x, y, much (0 to 1) of the way to the ground
  stir(map, x, y, much) {
    const cell = MIST.cell * 2;
    const edges = map.bounds();
    const cols = Math.ceil((edges.right - edges.left) / cell);
    const rows = Math.ceil((edges.bottom - edges.top) / cell);
    if (this.stirred?.map !== map || this.stirred.cols !== cols || this.stirred.rows !== rows) {
      this.stirred = { map, cols, rows, left: edges.left, top: edges.top, until: new Float32Array(cols * rows) };
    }
    const { until } = this.stirred;
    const col = (x - edges.left) / cell;
    const row = (y - edges.top) / cell;
    const reach = MIST.gap / cell;
    for (let r = Math.max(0, Math.floor(row - reach)); r <= Math.min(rows - 1, row + reach); r++) {
      for (let c = Math.max(0, Math.floor(col - reach)); c <= Math.min(cols - 1, col + reach); c++) {
        // rounder on the ground than it looks on the screen
        const open = 1 - Math.hypot(c + 0.5 - col, (r + 0.5 - row) * 1.4) / reach;
        if (open > 0) until[r * cols + c] = Math.max(until[r * cols + c], this.clock + MIST.closes * much * Math.min(1, open * 1.6));
      }
    }
  },

  // how open the gap at world x, y still is, 1 to 0
  opened(x, y) {
    const { cols, rows, left, top, until } = this.stirred;
    const cell = MIST.cell * 2;
    const u = Math.max(0, Math.min(cols - 1.001, (x - left) / cell - 0.5));
    const v = Math.max(0, Math.min(rows - 1.001, (y - top) / cell - 0.5));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const at = (k) => Math.max(0, until[k] - this.clock) / MIST.closes;
    const k = j * cols + i;
    const upper = at(k) + (at(k + 1) - at(k)) * (u - i);
    const lower = at(k + cols) + (at(k + cols + 1) - at(k + cols)) * (u - i);
    return upper + (lower - upper) * (v - j);
  },

  // how thick mist of look a is on the ground at world x, y: 0 or less is none, 1 is as thick as it gets
  thickness(a, area, x, y) {
    const { banks, wisps, bends } = MIST;
    const gone = this.clock * a.mistSpeed;
    const noise = atmosphereField('patches');
    const bend = (mistNoise(noise, (x - gone * bends.speed) / bends.across, y / bends.down + this.clock * 0.006) - 0.5) * bends.px;
    const bank = mistNoise(noise, (x - gone * banks.speed + bend) / banks.across, (y + bend) / banks.down);
    const wisp = mistNoise(noise, (x - gone * wisps.speed + bend) / wisps.across, (y + bend * 0.7) / wisps.down - this.clock * 0.004);
    let thick = Math.min(1, (bank * 0.5 + wisp * 0.5 - (1 - a.mistCover / 100)) * 2.8);
    // ragged at an area's edge, as only its thickest parts get that far
    if (area) thick -= (1 - areaAmount(area, x, y)) * 1.3;
    if (this.stirred && thick > 0) {
      const open = this.opened(x, y);
      if (open > 0) thick += MIST.heap * Math.min(1, thick * 2) * Math.max(0, 1 - Math.abs(open - 0.2) / 0.2) - open * 1.8;
    }
    return Math.min(1, thick);
  },

  // how much of what's on map's ground at world x, y it hides, 0 to 1, as a function of them, or null with no mist. for what
  // shines under it: mist's lit by the light map too, so that would show on it sharp and bright
  hides(map) {
    const all = this.on(map);
    if (!all.length) return null;
    // the rows in front of it stand up over it
    return (x, y) => 1 - all.reduce((seen, { a, area, strength }) => seen * (1 - Math.min(1, (a.mistAmount / 100) * strength * Math.max(0, this.thickness(a, area, x, y + a.mistHeight / 2)) * 2)), 1);
  },

  // the same rows again, faintly, over the light (sketch.js)
  drawGlow() {
    this.glowing?.draw();
  },

  // things (sorted) with each run of rows that have nothing between them as one, put together at their own small size:
  // scaling every row up across the screen was a quarter of a frame without a graphics card. all of them go together
  // once more for drawGlow()
  join(things) {
    this.glowing = null;
    if (!this.shown.length) return things;
    const runs = [];
    const list = [];
    for (const thing of things) {
      const run = thing.mist && list[list.length - 1]?.rows;
      if (run) run.push(thing.mist);
      else if (thing.mist) {
        runs.push([thing.mist]);
        list.push({ rows: runs[runs.length - 1] });
      } else list.push(thing);
    }
    runs.push(this.shown.map((band) => band.mist));
    const cell = MIST.cell;
    const step = MIST.apart / cell;
    const { h } = this.shown[0].mist;
    let down = 0;
    const places = runs.map((rows) => {
      const x = Math.min(...rows.map((r) => r.x));
      const first = Math.min(...rows.map((r) => r.row));
      const at = { x, first, top: down, w: Math.max(...rows.map((r) => r.x + r.w * cell - x)) / cell, h: (Math.max(...rows.map((r) => r.row)) - first) * step + h };
      down += at.h;
      return at;
    });
    const canvas = (this.joined ??= document.createElement('canvas'));
    const wide = Math.max(...places.map((p) => p.w));
    if (canvas.width < wide || canvas.height < down) {
      canvas.width = Math.max(canvas.width, wide);
      canvas.height = Math.max(canvas.height, Math.ceil(down / 64) * 64);
    }
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, down);
    c.imageSmoothingEnabled = false;
    const drawn = runs.map((rows, i) => {
      const p = places[i];
      for (const r of rows) {
        c.globalAlpha = r.alpha * (i === runs.length - 1 ? MIST.glow : 1);
        c.drawImage(this.canvas, 0, r.slot * h, r.w, h, (r.x - p.x) / cell, p.top + (r.row - p.first) * step, r.w, h);
      }
      return { y: rows[rows.length - 1].row * MIST.apart, draw: () => {
        const ctx = drawingContext;
        const smooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(canvas, 0, p.top, p.w, p.h, p.x, p.first * MIST.apart - (h - 1) * cell, p.w * cell, p.h * cell);
        ctx.imageSmoothingEnabled = smooth;
      } };
    });
    this.glowing = drawn.pop();
    return list.map((thing) => (thing.rows ? drawn[runs.indexOf(thing.rows)] : thing));
  },

  // its rows on screen, each { y, mist } to be sorted in with the things on the map and then put together (join(), sketch.js)
  // seen is what's in view right now, if view's what's nearly in it as well (Camera.wideView())
  things(map, view, seen = view) {
    const wanted = [];
    for (const { a, area, strength } of this.on(map)) {
      const box = area ? areaBox(area) : map.bounds();
      // on whole cells, so what's in a px doesn't change as the camera moves
      const snap = (x) => Math.floor(x / MIST.cell) * MIST.cell;
      const x0 = Math.max(snap(box.left), snap(view.left - MIST.margin));
      const x1 = Math.min(box.right, view.right + MIST.margin);
      const last = Math.min(box.bottom, view.bottom + a.mistHeight);
      if (x1 <= x0) continue;
      for (let row = Math.ceil(Math.max(box.top, view.top) / MIST.apart); row * MIST.apart < last; row++) wanted.push({ map, a, area, strength, row, x0, x1, left: Math.max(box.left, view.left) });
    }
    if (!wanted.length) return (this.shown = []);
    // as many px as the biggest needs, with a clear one round each so they don't blur into each other
    // (the view's size is a hair over or under as the camera moves, and a new size wipes every row)
    const fit = (px, each) => Math.ceil(px / each - 0.01);
    const w = fit(view.right - view.left + MIST.margin * 2, MIST.cell) + 3;
    const h = Math.ceil(Math.max(...wanted.map(({ a }) => a.mistHeight)) / MIST.cell) + 2;
    // a slot for each row on screen, by its number, so it keeps the same one while it's in sight
    const count = fit(view.bottom - view.top + h * MIST.cell, MIST.apart) + 4;
    const looks = [...new Set(wanted.map(({ area }) => area))];
    const canvas = (this.canvas ??= document.createElement('canvas'));
    if (canvas.width !== w || canvas.height !== h * count * looks.length) {
      canvas.width = w;
      canvas.height = h * count * looks.length;
      this.slots = [];
    }
    const every = 1 / (MIST.redraws * Graphics.now.plants);
    let ready = MIST.ready;
    return (this.shown = wanted.map((band) => {
      const slot = looks.indexOf(band.area) * count + ((band.row % count) + count) % count;
      let was = this.slots[slot];
      const same = was && was.row === band.row && was.area === band.area;
      // its end is about to show
      const short = same && (band.left < was.x0 || Math.min(band.x1, view.right) > was.x1);
      const y = band.row * MIST.apart;
      if (!same && (y < seen.top || y - band.a.mistHeight > seen.bottom) && ready-- <= 0) return null;
      if (!same || short || this.clock - was.at >= every) {
        this.paint(band, slot, w, h);
        // the first time, as if some of the way to the next, so they take turns after
        was = this.slots[slot] = { row: band.row, area: band.area, x0: band.x0, x1: band.x1, at: same ? this.clock : this.clock - every * ((band.row * 0.618) % 1) };
      }
      return { y, mist: { row: band.row, slot, w, h, x: was.x0 - MIST.cell, alpha: (band.a.mistAmount / 100) * band.strength } };
    }).filter(Boolean));
  },

  // works out one row's picture and puts it in its slot
  paint({ map, a, area, row, x0, x1 }, slot, w, h) {
    const ctx = this.canvas.getContext('2d');
    if (this.pixels?.width !== w || this.pixels.height !== h) this.pixels = ctx.createImageData(w, h);
    const px = new Uint32Array(this.pixels.data.buffer);
    px.fill(0);
    const [r, g, b] = hexToRgb(a.mistColour); // particles.js
    const { lumps } = MIST;
    const noise = atmosphereField('patches');
    const gone = this.clock * a.mistSpeed * lumps.speed;
    const tall = a.mistHeight / MIST.cell;
    const y = row * MIST.apart;
    const cols = Math.min(w - 2, Math.ceil((x1 - x0) / MIST.cell));
    const tileRow = map.rowAt(y);
    // paler at the top of a hump, where the sky gets to it, and darker down in it
    const rgb = new Uint8ClampedArray(h * 4);
    // how solid it is that far up: its foot thins out, or the rows would show as lines
    const foot = [];
    for (let up = 0; up < h; up++) {
      const pale = 0.72 + 0.28 * Math.min(1, up / (tall * 0.6));
      rgb.set([r * pale, g * pale, b * (0.8 + 0.2 * pale)], up * 4);
      foot[up] = 255 * MIST.solid * Math.min(1, (up + 1) / 5);
    }
    const colours = new Uint32Array(rgb.buffer);
    const soft = tall * 0.35;
    // how thick it is and how high its billows are, at col and the next one it's worked out at
    const every = Graphics.far ? MIST.far : 1;
    const lumpAt = (x) => mistNoise(noise, (x - gone) / lumps.across, y / lumps.down + this.clock * 0.02);
    const xOf = (col) => x0 + (col + 0.5) * MIST.cell;
    let [thick1, lump1] = [this.thickness(a, area, xOf(0), y), lumpAt(xOf(0))];
    let [thick0, lump0] = [thick1, lump1];
    for (let col = 0; col < cols; col++) {
      const x = xOf(col);
      const part = (col % every) / every;
      if (part === 0) {
        [thick0, lump0] = [thick1, lump1];
        [thick1, lump1] = [this.thickness(a, area, xOf(col + every), y), lumpAt(xOf(col + every))];
      }
      const thick = thick0 + (thick1 - thick0) * part;
      if (thick <= 0) continue;
      const tile = map.get(map.colAt(x), tileRow);
      if (tile?.solid && !tile.liquid) continue;
      // billows along the top, each its own height
      const lump = lump0 + (lump1 - lump0) * part;
      const top = (0.4 + 0.6 * thick) * tall * (1 - lumps.much + lumps.much * lump);
      // thins out towards its top and where there's hardly any
      const much = Math.min(1, thick * 1.8);
      const ups = Math.min(h - 2, top);
      let i = (h - 2) * w + col + 1;
      for (let up = 0; up < ups; up++, i -= w) {
        const left = (top - up) / soft;
        const solid = foot[up] * much * (left >= 1 ? 1 : left * left * (3 - 2 * left));
        px[i] = colours[up] | (Math.round(solid) << 24);
      }
    }
    ctx.putImageData(this.pixels, 0, slot * h);
  },
};
